"""
Re-benchmark CPU vs GPU FPS excluding model load time,
using a clip where people are visible in most frames.
"""

import argparse
import os
import time
import cv2
import numpy as np
import torch
from ultralytics import YOLO

COCO_PERSON = 0


def bench_device(clip_path: str, device: str, max_frames: int = 200) -> dict:
    det_model = YOLO("yolov8n.pt")
    pose_model = YOLO("yolov8n-pose.pt")

    # Warmup (excluded from timed section)
    dummy = np.zeros((480, 640, 3), dtype=np.uint8)
    det_model.predict(dummy, device=device, verbose=False)
    pose_model.predict(dummy, device=device, verbose=False)
    if device.startswith("cuda"):
        torch.cuda.synchronize()

    cap = cv2.VideoCapture(clip_path)
    frames = 0
    person_frames = 0
    pose_runs = 0

    t0 = time.perf_counter()
    while frames < max_frames:
        ok, frame = cap.read()
        if not ok:
            break
        det = det_model.track(
            frame,
            persist=True,
            tracker="bytetrack.yaml",
            classes=[COCO_PERSON],
            conf=0.35,
            device=device,
            verbose=False,
        )[0]
        if det.boxes is not None and len(det.boxes) > 0:
            person_frames += 1
            pose_model.predict(frame, conf=0.35, device=device, verbose=False)
            pose_runs += 1
        frames += 1

    if device.startswith("cuda"):
        torch.cuda.synchronize()
    elapsed = time.perf_counter() - t0
    cap.release()

    return {
        "device": device,
        "frames": frames,
        "person_frames": person_frames,
        "person_pct": (person_frames / max(frames, 1)) * 100.0,
        "pose_runs": pose_runs,
        "elapsed_s": elapsed,
        "fps": frames / max(elapsed, 1e-6),
    }


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--clip", required=True, help="Path to clip with people visible in most frames")
    parser.add_argument("--max-frames", type=int, default=200)
    args = parser.parse_args()

    print(f"Clip: {os.path.basename(args.clip)} | PyTorch: {torch.__version__} | CUDA: {torch.cuda.is_available()}")
    if torch.cuda.is_available():
        print(f"GPU: {torch.cuda.get_device_name(0)}")

    devices = ["cpu"]
    if torch.cuda.is_available():
        devices.append("cuda:0")

    for d in devices:
        res = bench_device(args.clip, d, max_frames=args.max_frames)
        print(
            f"[{res['device']}] {res['frames']} frames | {res['elapsed_s']:.2f}s | "
            f"{res['fps']:.2f} FPS (excl. model load) | "
            f"person_frames={res['person_frames']}/{res['frames']} ({res['person_pct']:.1f}%) | "
            f"pose_runs={res['pose_runs']}"
        )


if __name__ == "__main__":
    main()
