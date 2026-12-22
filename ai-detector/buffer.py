"""
Memory-efficient JPEG rolling frame buffer and H.264 MP4 clip exporter.
Uses ffmpeg (-c:v libx264 -pix_fmt yuv420p -movflags +faststart) so clips
play natively in all browsers, and computes SHA-256 hashes of every file.
"""

import collections
import hashlib
import logging
import os
import shutil
import subprocess
import tempfile
import threading
import time
from dataclasses import dataclass
from typing import Callable, Deque, List, Optional, Tuple

import cv2
import numpy as np

log = logging.getLogger(__name__)


@dataclass
class BufferedFrame:
    ts_epoch: float          # frame timestamp in seconds (video pos for files, UTC epoch for live)
    jpeg_bytes: bytes        # JPEG-encoded frame to keep RAM usage low


def sha256_file(path: str) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


class RollingJpegBuffer:
    """Thread-safe rolling buffer holding the last `pre_seconds` of JPEG frames."""

    def __init__(self, pre_seconds: float = 10.0, jpeg_quality: int = 80, max_fps: float = 15.0):
        self.pre_seconds = pre_seconds
        self.jpeg_quality = jpeg_quality
        self.min_interval = 1.0 / max(max_fps, 1.0)
        self._frames: Deque[BufferedFrame] = collections.deque()
        self._lock = threading.Lock()
        self._last_stored_ts: Optional[float] = None

    def add_frame(self, ts_epoch: float, frame_bgr: np.ndarray) -> Optional[bytes]:
        if self._last_stored_ts is not None and (ts_epoch - self._last_stored_ts) < self.min_interval:
            return None
        ok, buf = cv2.imencode(".jpg", frame_bgr, [int(cv2.IMWRITE_JPEG_QUALITY), self.jpeg_quality])
        if not ok:
            return None
        raw = buf.tobytes()
        with self._lock:
            self._frames.append(BufferedFrame(ts_epoch=ts_epoch, jpeg_bytes=raw))
            self._last_stored_ts = ts_epoch
            cutoff = ts_epoch - self.pre_seconds
            while self._frames and self._frames[0].ts_epoch < cutoff:
                self._frames.popleft()
        return raw

    def snapshot_range(self, start_ts: float, end_ts: float) -> List[BufferedFrame]:
        with self._lock:
            return [f for f in self._frames if start_ts <= f.ts_epoch <= end_ts]

    def get_all(self) -> List[BufferedFrame]:
        with self._lock:
            return list(self._frames)

    def clear(self) -> None:
        with self._lock:
            self._frames.clear()
            self._last_stored_ts = None


def encode_h264_mp4(frames: List[BufferedFrame], output_path: str, default_fps: float = 12.0) -> Tuple[str, str]:
    """
    Encodes a list of JPEG BufferedFrames into a browser-compatible H.264 MP4
    using ffmpeg, and returns (output_path, sha256_hex).
    """
    if not frames:
        raise ValueError("Cannot encode MP4 clip: no frames provided.")

    ffmpeg_bin = shutil.which("ffmpeg")
    if not ffmpeg_bin:
        try:
            import imageio_ffmpeg
            ffmpeg_bin = imageio_ffmpeg.get_ffmpeg_exe()
        except Exception:
            pass
    if not ffmpeg_bin:
        raise RuntimeError("ffmpeg executable not found on PATH. Install ffmpeg or imageio-ffmpeg to encode H.264 MP4 clips.")

    os.makedirs(os.path.dirname(os.path.abspath(output_path)), exist_ok=True)

    # Estimate actual FPS from frame timestamps when possible
    duration = frames[-1].ts_epoch - frames[0].ts_epoch
    if duration > 0.2 and len(frames) > 2:
        fps = max(1.0, min(30.0, (len(frames) - 1) / duration))
    else:
        fps = default_fps

    with tempfile.TemporaryDirectory(prefix="bv_clip_") as tmpdir:
        for idx, bf in enumerate(frames):
            img_path = os.path.join(tmpdir, f"frame_{idx:05d}.jpg")
            with open(img_path, "wb") as f:
                f.write(bf.jpeg_bytes)

        pattern = os.path.join(tmpdir, "frame_%05d.jpg")
        cmd = [
            ffmpeg_bin,
            "-y",
            "-framerate", f"{fps:.2f}",
            "-i", pattern,
            "-c:v", "libx264",
            "-preset", "veryfast",
            "-crf", "23",
            "-pix_fmt", "yuv420p",
            "-movflags", "+faststart",
            output_path,
        ]
        proc = subprocess.run(cmd, capture_output=True, text=True, timeout=120)
        if proc.returncode != 0:
            raise RuntimeError(f"ffmpeg encoding failed ({proc.returncode}): {proc.stderr[-500:]}")

    return output_path, sha256_file(output_path)


def save_snapshot_jpeg(frame_bgr: np.ndarray, output_path: str, quality: int = 90) -> Tuple[str, str]:
    os.makedirs(os.path.dirname(os.path.abspath(output_path)), exist_ok=True)
    ok, buf = cv2.imencode(".jpg", frame_bgr, [int(cv2.IMWRITE_JPEG_QUALITY), quality])
    if not ok:
        raise RuntimeError("Failed to encode snapshot JPEG.")
    with open(output_path, "wb") as f:
        f.write(buf.tobytes())
    return output_path, sha256_file(output_path)


def cleanup_expired_files(storage_dir: str, retention_days: int) -> int:
    if retention_days <= 0 or not os.path.isdir(storage_dir):
        return 0
    cutoff = time.time() - (retention_days * 86400)
    removed = 0
    for root, _, files in os.walk(storage_dir):
        for fname in files:
            fpath = os.path.join(root, fname)
            try:
                if os.path.getmtime(fpath) < cutoff:
                    os.remove(fpath)
                    removed += 1
            except OSError as e:
                log.warning("Could not delete expired file %s: %s", fpath, e)
    return removed


class PendingClipRecorder:
    """
    Collects post-event frames up to `end_ts = event_ts + post_seconds`,
    then asynchronously encodes the H.264 MP4 clip and invokes `on_complete`.
    """

    def __init__(
        self,
        event_id: str,
        start_ts: float,
        post_end_ts: float,
        pre_frames: List[BufferedFrame],
        clip_path: str,
        snapshot_path: str,
        snapshot_sha256: str,
        on_complete: Callable[[str, str, str, str, str, float], None],
    ):
        self.event_id = event_id
        self.start_ts = start_ts
        self.post_end_ts = post_end_ts
        self.frames: List[BufferedFrame] = list(pre_frames)
        self.clip_path = clip_path
        self.snapshot_path = snapshot_path
        self.snapshot_sha256 = snapshot_sha256
        self.on_complete = on_complete
        self._done = False

    def feed(self, bf: Optional[BufferedFrame]) -> bool:
        """Returns True once clip encoding has been dispatched."""
        if self._done:
            return True
        if bf is not None:
            if not self.frames or bf.ts_epoch > self.frames[-1].ts_epoch:
                self.frames.append(bf)
            if bf.ts_epoch >= self.post_end_ts:
                self.finalize()
                return True
        return False

    def finalize(self) -> None:
        if self._done:
            return
        self._done = True
        frames_copy = list(self.frames)
        end_ts = frames_copy[-1].ts_epoch if frames_copy else self.post_end_ts

        def _worker():
            try:
                clip_p, clip_hash = encode_h264_mp4(frames_copy, self.clip_path)
                self.on_complete(
                    self.event_id,
                    self.snapshot_path,
                    self.snapshot_sha256,
                    clip_p,
                    clip_hash,
                    end_ts,
                )
            except Exception as e:
                log.error("Failed to encode clip for %s: %s", self.event_id, e)

        t = threading.Thread(target=_worker, name=f"clip-enc-{self.event_id}", daemon=True)
        t.start()
