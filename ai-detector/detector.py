"""
BlockVault Real-Time AI Incident Detector (Phase 1: Fall Detection end-to-end).

Features:
- Fetches camera URL, ID, and location from Spring Boot /api/internal/ai/cameras
  (never opens the H2 database directly), or runs on a recorded video file.
- Validates live stream URLs with SSRF rules matching Java SsrfValidator.
- Separate capture and inference threads with a single latest-frame slot (drops stale frames).
- Automatic exponential-backoff reconnection on live stream drops.
- Memory-efficient JPEG rolling frame buffer (-10s to +10s) and ffmpeg H.264 MP4 clip export.
- Computes SHA-256 hash of every snapshot and video clip.
- Timestamps:
    * Recorded files: video position (CAP_PROP_POS_MSEC or frame_index / fps fallback).
    * Live streams: UTC receive time (includes network delay; tagged FRAME_RECEIVED_UTC).
- Unique event_id + on-disk JSONL retry queue if backend is temporarily unreachable.
- Creates incident immediately on confirmation, then attaches snapshot/clip hashes once written.
"""

import argparse
import datetime
import json
import logging
import os
import threading
import time
import uuid
from typing import Dict, List, Optional, Tuple

import cv2
import numpy as np
import torch
from ultralytics import YOLO

from backend_client import BackendClient
from buffer import (
    BufferedFrame,
    PendingClipRecorder,
    RollingJpegBuffer,
    cleanup_expired_files,
    save_snapshot_jpeg,
)
from config import DetectorConfig
from fall_detector import FallEvent, FallRuleDetector
from ssrf import SsrfError, validate_stream_url

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
log = logging.getLogger("bv-detector")

COCO_PERSON = 0


def epoch_to_utc_iso(ts_epoch: float) -> str:
    return datetime.datetime.fromtimestamp(ts_epoch, tz=datetime.timezone.utc).isoformat().replace("+00:00", "Z")


class LatestFrameSlot:
    """Single-slot handoff between capture and inference; drops stale frames."""

    def __init__(self):
        self._lock = threading.Lock()
        self._item: Optional[Tuple[float, np.ndarray, Optional[BufferedFrame]]] = None
        self._new_event = threading.Event()

    def put(self, ts_epoch: float, frame: np.ndarray, bf: Optional[BufferedFrame]) -> None:
        with self._lock:
            self._item = (ts_epoch, frame, bf)
            self._new_event.set()

    def get(self, timeout: float = 0.5) -> Optional[Tuple[float, np.ndarray, Optional[BufferedFrame]]]:
        if not self._new_event.wait(timeout=timeout):
            return None
        with self._lock:
            item = self._item
            self._item = None
            self._new_event.clear()
            return item


def build_keypoint_map(pose_result) -> List[Tuple[Tuple[float, float, float, float], np.ndarray, np.ndarray]]:
    items = []
    if pose_result is None or pose_result.keypoints is None or pose_result.boxes is None:
        return items
    boxes_xyxy = pose_result.boxes.xyxy.cpu().numpy()
    kps_xy = pose_result.keypoints.xy.cpu().numpy()
    kps_conf = pose_result.keypoints.conf.cpu().numpy() if pose_result.keypoints.conf is not None else None
    for i in range(len(boxes_xyxy)):
        kc = kps_conf[i] if kps_conf is not None else np.ones(len(kps_xy[i]))
        items.append((tuple(boxes_xyxy[i].tolist()), kps_xy[i], kc))
    return items


def box_iou(a: Tuple[float, float, float, float], b: Tuple[float, float, float, float]) -> float:
    ax1, ay1, ax2, ay2 = a
    bx1, by1, bx2, by2 = b
    ix1, iy1 = max(ax1, bx1), max(ay1, by1)
    ix2, iy2 = min(ax2, bx2), min(ay2, by2)
    iw, ih = max(0.0, ix2 - ix1), max(0.0, iy2 - iy1)
    inter = iw * ih
    area_a = max(0.0, ax2 - ax1) * max(0.0, ay2 - ay1)
    area_b = max(0.0, bx2 - bx1) * max(0.0, by2 - by1)
    denom = area_a + area_b - inter
    return inter / denom if denom > 0 else 0.0


def match_pose(person_box, pose_items):
    best_iou = 0.25
    best = (None, None)
    for pbox, kxy, kc in pose_items:
        score = box_iou(person_box, pbox)
        if score > best_iou:
            best_iou = score
            best = (kxy, kc)
    return best


class CameraPipeline:
    """Runs capture + rolling JPEG buffer + YOLOv8n/pose + fall rules for one source."""

    def __init__(
        self,
        camera_id: str,
        camera_location: str,
        source_url: str,
        is_file: bool,
        config: DetectorConfig,
        backend: BackendClient,
        det_model: YOLO,
        pose_model: YOLO,
        device: str,
    ):
        self.camera_id = camera_id
        self.camera_location = camera_location
        self.source_url = source_url
        self.is_file = is_file
        self.cfg = config
        self.backend = backend
        self.det_model = det_model
        self.pose_model = pose_model
        self.device = device
        self.timestamp_source = "VIDEO_POSITION" if is_file else "FRAME_RECEIVED_UTC"

        # For recorded files, anchor epoch to file start UTC so DB Instant is valid ISO 8601
        self._file_base_epoch = time.time() if is_file else 0.0
        self.slot = LatestFrameSlot()
        self.buffer = RollingJpegBuffer(
            pre_seconds=config.pre_event_seconds,
            jpeg_quality=config.buffer_jpeg_quality,
            max_fps=config.max_buffer_fps,
        )
        self.fall_detector = FallRuleDetector(config)
        self._pending_recorders: List[PendingClipRecorder] = []
        self._stop_event = threading.Event()
        self._capture_thread: Optional[threading.Thread] = None
        self._model_lock = threading.Lock()
        self.detected_events: List[FallEvent] = []

    def _frame_timestamp(self, cap: cv2.VideoCapture, frame_idx: int, src_fps: float) -> float:
        if self.is_file:
            pos_ms = cap.get(cv2.CAP_PROP_POS_MSEC)
            if pos_ms and pos_ms > 0:
                return pos_ms / 1000.0
            return frame_idx / max(src_fps, 1.0)
        return time.time()

    def _capture_loop(self) -> None:
        delay = self.cfg.reconnect_initial_delay
        while not self._stop_event.is_set():
            if not self.is_file:
                try:
                    validate_stream_url(self.source_url, allow_lan_ips=self.cfg.allow_lan_ips)
                except SsrfError as e:
                    log.error("[%s] SSRF rejected stream URL: %s", self.camera_id, e)
                    self._stop_event.wait(self.cfg.reconnect_max_delay)
                    continue

            cap = cv2.VideoCapture(self.source_url)
            if not cap.isOpened():
                log.warning("[%s] Failed to open source %s. Retrying in %.1fs...", self.camera_id, self.source_url, delay)
                cap.release()
                if self.is_file:
                    break
                self._stop_event.wait(delay)
                delay = min(self.cfg.reconnect_max_delay, delay * 2.0)
                continue

            delay = self.cfg.reconnect_initial_delay
            src_fps = cap.get(cv2.CAP_PROP_FPS) or 25.0
            frame_idx = 0
            log.info("[%s] Connected to %s (src_fps=%.1f, ts_source=%s)", self.camera_id, self.source_url, src_fps, self.timestamp_source)

            try:
                while not self._stop_event.is_set():
                    ok, frame = cap.read()
                    if not ok:
                        if self.is_file:
                            log.info("[%s] Reached end of recorded file (%d frames).", self.camera_id, frame_idx)
                        else:
                            log.warning("[%s] Stream dropped. Reconnecting...", self.camera_id)
                        break
                    ts = self._frame_timestamp(cap, frame_idx, src_fps)
                    frame_idx += 1
                    raw_jpg = self.buffer.add_frame(ts, frame)
                    bf = BufferedFrame(ts_epoch=ts, jpeg_bytes=raw_jpg) if raw_jpg else None
                    # Feed any active post-event clip recorders
                    for rec in list(self._pending_recorders):
                        if rec.feed(bf):
                            self._pending_recorders.remove(rec)
                    self.slot.put(ts, frame, bf)
            finally:
                cap.release()

            if self.is_file:
                self._stop_event.set()
                break
            self._stop_event.wait(delay)
            delay = min(self.cfg.reconnect_max_delay, delay * 2.0)

    def _on_clip_encoded(
        self,
        event_id: str,
        snapshot_path: str,
        snapshot_sha256: str,
        clip_path: str,
        clip_sha256: str,
        end_ts: float,
    ) -> None:
        end_epoch = (self._file_base_epoch + end_ts) if self.is_file else end_ts
        payload = {
            "endTime": epoch_to_utc_iso(end_epoch),
            "snapshotPath": os.path.abspath(snapshot_path),
            "clipPath": os.path.abspath(clip_path),
            "snapshotSha256": snapshot_sha256,
            "clipSha256": clip_sha256,
        }
        self.backend.attach_evidence(event_id, payload)
        log.info("[%s] Evidence attached for %s (clip=%s sha256=%s...)", self.camera_id, event_id, os.path.basename(clip_path), clip_sha256[:12])

    def _handle_fall_event(self, event: FallEvent, frame: np.ndarray, detected_objects: List[Dict]) -> None:
        self.detected_events.append(event)
        event_id = f"EV-FALL-{self.camera_id}-{uuid.uuid4().hex[:10].upper()}"
        start_epoch = (self._file_base_epoch + event.start_ts) if self.is_file else event.start_ts
        confirm_epoch = (self._file_base_epoch + event.confirm_ts) if self.is_file else event.confirm_ts

        # 1. Create incident immediately on confirmation
        payload = {
            "eventId": event_id,
            "category": event.category,
            "severity": event.severity,
            "label": event.label,
            "confidence": event.confidence,
            "startTime": epoch_to_utc_iso(start_epoch),
            "endTime": epoch_to_utc_iso(confirm_epoch),
            "timestampSource": self.timestamp_source,
            "cameraId": self.camera_id,
            "cameraLocation": self.camera_location,
            "detectedObjectsJson": json.dumps(detected_objects),
            "peopleCount": event.people_count,
            "modelName": f"{os.path.basename(self.cfg.det_model_path)}+{os.path.basename(self.cfg.pose_model_path)}",
            "modelVersion": self.cfg.model_version,
        }
        self.backend.create_incident(payload)

        # 2. Save snapshot immediately & compute SHA-256
        inc_dir = os.path.join(self.cfg.storage_dir, self.camera_id, event_id)
        snapshot_path = os.path.join(inc_dir, "snapshot.jpg")
        clip_path = os.path.join(inc_dir, "clip.mp4")
        snap_p, snap_hash = save_snapshot_jpeg(frame, snapshot_path)

        # 3. Grab pre-event rolling buffer (-10s) and schedule post-event (+10s) clip encoding
        pre_frames = self.buffer.snapshot_range(event.start_ts - self.cfg.pre_event_seconds, event.confirm_ts)
        recorder = PendingClipRecorder(
            event_id=event_id,
            start_ts=event.start_ts,
            post_end_ts=event.start_ts + self.cfg.post_event_seconds,
            pre_frames=pre_frames,
            clip_path=clip_path,
            snapshot_path=snap_p,
            snapshot_sha256=snap_hash,
            on_complete=self._on_clip_encoded,
        )
        self._pending_recorders.append(recorder)
        log.info(
            "[%s] TRIGGERED %s | eventId=%s | start_ts=%.2fs | confirm_ts=%.2fs | conf=%.2f",
            self.camera_id, event.label, event_id, event.start_ts, event.confirm_ts, event.confidence,
        )

    def run(self) -> None:
        self._capture_thread = threading.Thread(target=self._capture_loop, name=f"cap-{self.camera_id}", daemon=True)
        self._capture_thread.start()

        while not self._stop_event.is_set() or True:
            item = self.slot.get(timeout=0.3)
            if item is None:
                if self._stop_event.is_set():
                    break
                continue
            ts, frame, _ = item
            self._process_frame(ts, frame)

        # Finalize any open post-event clip recorders when file ends
        for rec in list(self._pending_recorders):
            rec.finalize()
        self._pending_recorders.clear()

    def _process_frame(self, ts: float, frame: np.ndarray) -> None:
        with self._model_lock:
            det_res = self.det_model.track(
                frame,
                persist=True,
                tracker="bytetrack.yaml",
                classes=[COCO_PERSON],
                conf=self.cfg.person_conf,
                device=self.device,
                verbose=False,
            )[0]

            if det_res.boxes is None or len(det_res.boxes) == 0:
                return

            boxes = det_res.boxes.xyxy.cpu().numpy()
            confs = det_res.boxes.conf.cpu().numpy()
            ids = det_res.boxes.id.int().cpu().tolist() if det_res.boxes.id is not None else list(range(len(boxes)))
            people_count = len(boxes)

            # Run YOLOv8n-pose ONLY when a person is present
            pose_res = self.pose_model.predict(
                frame,
                conf=self.cfg.pose_conf,
                device=self.device,
                verbose=False,
            )[0]
            pose_items = build_keypoint_map(pose_res)

        detected_objects = []
        triggered_event: Optional[FallEvent] = None
        for box, conf, tid in zip(boxes, confs, ids):
            b_tuple = tuple(float(v) for v in box.tolist())
            detected_objects.append({
                "trackId": int(tid),
                "class": "person",
                "confidence": round(float(conf), 3),
                "bbox": [round(v, 1) for v in b_tuple],
            })
            kxy, kc = match_pose(b_tuple, pose_items)
            ev = self.fall_detector.update(
                ts=ts,
                track_id=int(tid),
                bbox=b_tuple,
                det_conf=float(conf),
                keypoints_xy=kxy,
                keypoints_conf=kc,
                people_count=people_count,
            )
            if ev is not None and triggered_event is None:
                triggered_event = ev

        if triggered_event is not None:
            self._handle_fall_event(triggered_event, frame, detected_objects)

    def stop(self) -> None:
        self._stop_event.set()
        if self._capture_thread and self._capture_thread.is_alive():
            self._capture_thread.join(timeout=3.0)


def main() -> None:
    parser = argparse.ArgumentParser(description="BlockVault AI Incident Detector (Fall Detection)")
    parser.add_argument("--video", type=str, help="Run on a local recorded video file instead of polling backend cameras")
    parser.add_argument("--camera-id", type=str, default="FILE-TEST-01", help="Camera ID label for --video mode")
    parser.add_argument("--location", type=str, default="Recorded Test Clip", help="Camera location for --video mode")
    args = parser.parse_args()

    cfg = DetectorConfig()
    device = "cuda:0" if torch.cuda.is_available() else "cpu"
    log.info("Starting BlockVault AI Detector | device=%s | backend=%s", device, cfg.backend_url)

    cleanup_expired_files(cfg.storage_dir, cfg.retention_days)

    det_model = YOLO(cfg.det_model_path)
    pose_model = YOLO(cfg.pose_model_path)
    backend = BackendClient(cfg)
    backend.flush_queue()

    if args.video:
        pipeline = CameraPipeline(
            camera_id=args.camera_id,
            camera_location=args.location,
            source_url=args.video,
            is_file=True,
            config=cfg,
            backend=backend,
            det_model=det_model,
            pose_model=pose_model,
            device=device,
        )
        pipeline.run()
        # Give async ffmpeg encoder a moment to finish
        time.sleep(2.0)
        backend.flush_queue()
        return

    # Live mode: poll Spring Boot /api/internal/ai/cameras (never touches H2 directly)
    pipelines: Dict[str, CameraPipeline] = {}
    threads: Dict[str, threading.Thread] = {}
    try:
        while True:
            backend.flush_queue()
            try:
                cams = backend.fetch_cameras()
                active_ids = set()
                for c in cams:
                    cid = c.get("cameraId")
                    url = c.get("streamUrl")
                    if not cid or not url or not c.get("enabled"):
                        continue
                    active_ids.add(cid)
                    if cid not in pipelines:
                        p = CameraPipeline(
                            camera_id=cid,
                            camera_location=c.get("location") or c.get("name") or cid,
                            source_url=url,
                            is_file=False,
                            config=cfg,
                            backend=backend,
                            det_model=det_model,
                            pose_model=pose_model,
                            device=device,
                        )
                        pipelines[cid] = p
                        t = threading.Thread(target=p.run, name=f"pipe-{cid}", daemon=True)
                        threads[cid] = t
                        t.start()
                        log.info("Started pipeline for camera %s (%s)", cid, url)
                for cid in list(pipelines.keys()):
                    if cid not in active_ids:
                        pipelines.pop(cid).stop()
                        threads.pop(cid, None)
            except Exception as e:
                log.warning("Could not fetch camera list from backend: %s", e)

            time.sleep(cfg.camera_poll_seconds)
    except KeyboardInterrupt:
        log.info("Shutting down AI detector...")
        for p in pipelines.values():
            p.stop()


if __name__ == "__main__":
    main()
