"""
Unit tests for BlockVault AI Incident Detector (Phase 1: Fall Detection).
Verifies fall transition logic, slow-motion rejection, cooldown deduplication,
SSRF validation, JPEG rolling buffer, on-disk retry queue, and ffmpeg MP4 export.
"""

import os
import shutil
import tempfile
import unittest

import numpy as np

from backend_client import BackendClient
from buffer import RollingJpegBuffer, encode_h264_mp4, sha256_file
from config import DetectorConfig
from fall_detector import FallRuleDetector
from ssrf import SsrfError, validate_stream_url


class TestFallRuleDetector(unittest.TestCase):
    def setUp(self):
        self.cfg = DetectorConfig(
            max_transition_seconds=1.5,
            stay_down_seconds=1.5,
            min_confirm_frames=4,
            cooldown_seconds=30.0,
            min_drop_ratio=0.22,
            min_confidence=0.50,
        )
        self.det = FallRuleDetector(self.cfg)

    def test_rapid_fall_triggers_with_first_frame_timestamp(self):
        # Person upright at t=0.0..1.0 (tall bbox: 80x240, center_y=220)
        for t in [0.0, 0.5, 1.0]:
            ev = self.det.update(ts=t, track_id=1, bbox=(100, 100, 180, 340), det_conf=0.9)
            self.assertIsNone(ev)

        # Rapid fall by t=1.6 (horizontal bbox: 220x80, center_y=320 -> drop=100px / 240 = 0.42)
        ev = self.det.update(ts=1.6, track_id=1, bbox=(80, 280, 300, 360), det_conf=0.9)
        self.assertIsNone(ev)  # must stay down first

        # Stays down across several frames until t=3.2 (1.6s down >= 1.5s)
        triggered = None
        for t in [2.0, 2.4, 2.8, 3.2]:
            res = self.det.update(ts=t, track_id=1, bbox=(80, 280, 300, 360), det_conf=0.9)
            if res is not None:
                triggered = res

        self.assertIsNotNone(triggered)
        self.assertEqual(triggered.label, "Suspected Fall")
        self.assertEqual(triggered.category, "FALL")
        self.assertEqual(triggered.severity, 2)
        # First frame of the transition is t=1.0 (the last upright baseline), NOT confirmation t=3.2
        self.assertAlmostEqual(triggered.start_ts, 1.0, places=2)
        self.assertGreaterEqual(triggered.confirm_ts, 3.1)

        # Cooldown prevents duplicate alerts
        dup = self.det.update(ts=5.0, track_id=2, bbox=(80, 280, 300, 360), det_conf=0.95)
        self.assertIsNone(dup)

    def test_slow_lying_down_rejected(self):
        # Upright at t=0.0
        self.det.update(ts=0.0, track_id=1, bbox=(100, 100, 180, 340), det_conf=0.9)
        # Slowly transitions to horizontal at t=3.0 (3.0s > max_transition_seconds=1.5)
        for t in [3.0, 3.5, 4.0, 4.5, 5.0, 5.5]:
            ev = self.det.update(ts=t, track_id=1, bbox=(80, 280, 300, 360), det_conf=0.9)
            self.assertIsNone(ev)

    def test_brief_bend_recovers_without_alert(self):
        self.det.update(ts=0.0, track_id=1, bbox=(100, 100, 180, 340), det_conf=0.9)
        # Drops briefly at t=0.6..1.0
        self.assertIsNone(self.det.update(ts=0.6, track_id=1, bbox=(80, 280, 300, 360), det_conf=0.9))
        self.assertIsNone(self.det.update(ts=1.0, track_id=1, bbox=(80, 280, 300, 360), det_conf=0.9))
        # Stands back upright at t=1.4
        self.assertIsNone(self.det.update(ts=1.4, track_id=1, bbox=(100, 100, 180, 340), det_conf=0.9))
        self.assertIsNone(self.det.update(ts=2.5, track_id=1, bbox=(100, 100, 180, 340), det_conf=0.9))


class TestSsrfValidator(unittest.TestCase):
    def test_blocks_file_scheme(self):
        with self.assertRaises(SsrfError):
            validate_stream_url("file:///etc/passwd")

    def test_blocks_metadata_ip(self):
        with self.assertRaises(SsrfError):
            validate_stream_url("http://169.254.169.254/latest/meta-data/")

    def test_blocks_lan_when_disabled(self):
        with self.assertRaises(SsrfError):
            validate_stream_url("http://192.168.1.50:8080/video", allow_lan_ips=False)


class TestBufferAndRetryQueue(unittest.TestCase):
    def test_rolling_jpeg_buffer_trims_old_frames(self):
        buf = RollingJpegBuffer(pre_seconds=2.0, jpeg_quality=75, max_fps=10.0)
        frame = np.zeros((120, 160, 3), dtype=np.uint8)
        for t in [0.0, 0.5, 1.0, 1.5, 2.0, 2.5, 3.0]:
            buf.add_frame(t, frame)
        kept = buf.get_all()
        self.assertTrue(all(f.ts_epoch >= 1.0 for f in kept))
        self.assertGreaterEqual(len(kept), 3)

    def test_backend_disk_queue_on_unreachable(self):
        with tempfile.TemporaryDirectory() as tmp:
            qfile = os.path.join(tmp, "queue.jsonl")
            cfg = DetectorConfig(backend_url="http://127.0.0.1:19999", queue_file=qfile)
            client = BackendClient(cfg)
            ok = client.create_incident({"eventId": "EV-TEST-1", "label": "Suspected Fall"})
            self.assertFalse(ok)
            self.assertTrue(os.path.isfile(qfile))
            with open(qfile, "r", encoding="utf-8") as f:
                lines = [ln.strip() for ln in f if ln.strip()]
            self.assertEqual(len(lines), 1)

    @unittest.skipUnless(shutil.which("ffmpeg") is not None, "ffmpeg not installed on PATH")
    def test_ffmpeg_h264_mp4_encoding_and_sha256(self):
        buf = RollingJpegBuffer(pre_seconds=5.0, jpeg_quality=80, max_fps=10.0)
        for i in range(10):
            frame = np.full((120, 160, 3), fill_value=i * 20, dtype=np.uint8)
            buf.add_frame(i * 0.1, frame)
        with tempfile.TemporaryDirectory() as tmp:
            out_mp4 = os.path.join(tmp, "test_clip.mp4")
            path, digest = encode_h264_mp4(buf.get_all(), out_mp4)
            self.assertTrue(os.path.isfile(path))
            self.assertGreater(os.path.getsize(path), 0)
            self.assertEqual(len(digest), 64)
            self.assertEqual(digest, sha256_file(path))


if __name__ == "__main__":
    unittest.main(verbosity=2)
