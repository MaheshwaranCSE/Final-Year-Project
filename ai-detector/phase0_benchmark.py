"""
Phase 0 Feasibility Benchmark for BlockVault Incident Detection.

Runs YOLOv8n (person/vehicle detection + ByteTrack) and YOLOv8n-pose
(only when at least one person is detected) on local recorded video clips.
Reports measured FPS, detections, device info, and video-time vs wall-time.

NOTE: This script does NOT perform weapon, violence, fall, or collision
classification yet — it only verifies feasibility and baseline throughput.
"""

import glob
import os
import sys
import time
import torch
from ultralytics import YOLO
import cv2

COCO_PERSON = 0
COCO_VEHICLES = {1, 2, 3, 5, 7}  # bicycle, car, motorcycle, bus, truck
TRACK_CLASSES = [COCO_PERSON, *sorted(COCO_VEHICLES)]

MAX_FRAMES_PER_CLIP = 120  # cap per clip for fast feasibility benchmark (~4.8s at 25fps)


def collect_clips():
    clips = []
    # Workspace clips (.mjpeg)
    for p in sorted(glob.glob(os.path.join("..", "backend", "data", "camera-evidence", "**", "*.*"), recursive=True)):
        if p.lower().endswith((".mp4", ".mjpeg", ".avi", ".mov")) and os.path.getsize(p) > 0:
            clips.append(p)
    # Extracted zip clips (.mp4 + .mjpeg)
    zip_dir = r"C:\Users\Dell\.gemini\antigravity\brain\c87eb315-5b22-408c-bf11-cd75cb248051\scratch\extracted\Final-Year-Project\backend\data\camera-evidence"
    if os.path.isdir(zip_dir):
        for p in sorted(glob.glob(os.path.join(zip_dir, "**", "*.*"), recursive=True)):
            if p.lower().endswith((".mp4", ".mjpeg", ".avi", ".mov")) and os.path.getsize(p) > 0:
                clips.append(p)
    return clips[:8]  # benchmark 8 clips


def main():
    device = "cuda:0" if torch.cuda.is_available() else "cpu"
    print(f"PyTorch: {torch.__version__} | CUDA available: {torch.cuda.is_available()} | Device: {device}")
    if torch.cuda.is_available():
        print(f"GPU: {torch.cuda.get_device_name(0)}")

    clips = collect_clips()
    if not clips:
        print("No recorded clips found.")
        sys.exit(1)

    print(f"Found {len(clips)} clip(s) to benchmark (max {MAX_FRAMES_PER_CLIP} frames/clip).")
    det_model = YOLO("yolov8n.pt")
    pose_model = YOLO("yolov8n-pose.pt")

    # Warmup
    dummy = cv2.UMat(480, 640, cv2.CV_8UC3).get()
    det_model.predict(dummy, device=device, verbose=False)
    pose_model.predict(dummy, device=device, verbose=False)

    total_frames = 0
    total_wall = 0.0
    total_pose_runs = 0
    results_summary = []

    for clip in clips:
        name = os.path.basename(clip)
        cap = cv2.VideoCapture(clip)
        if not cap.isOpened():
            print(f"[SKIP] {name}: could not open")
            continue

        w = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
        h = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
        src_fps = cap.get(cv2.CAP_PROP_FPS) or 25.0

        frames_done = 0
        pose_runs = 0
        person_frames = 0
        vehicle_frames = 0
        track_ids = set()
        t_start = time.perf_counter()

        while frames_done < MAX_FRAMES_PER_CLIP:
            ok, frame = cap.read()
            if not ok:
                break
            video_pos_s = cap.get(cv2.CAP_PROP_POS_MSEC) / 1000.0
            det_res = det_model.track(
                frame,
                persist=True,
                tracker="bytetrack.yaml",
                classes=TRACK_CLASSES,
                conf=0.35,
                device=device,
                verbose=False,
            )[0]

            has_person = False
            has_vehicle = False
            if det_res.boxes is not None and len(det_res.boxes) > 0:
                clss = det_res.boxes.cls.int().tolist()
                if det_res.boxes.id is not None:
                    track_ids.update(det_res.boxes.id.int().tolist())
                for c in clss:
                    if c == COCO_PERSON:
                        has_person = True
                    elif c in COCO_VEHICLES:
                        has_vehicle = True

            if has_person:
                person_frames += 1
                pose_model.predict(frame, conf=0.35, device=device, verbose=False)
                pose_runs += 1
            if has_vehicle:
                vehicle_frames += 1

            frames_done += 1

        wall = time.perf_counter() - t_start
        cap.release()

        fps = frames_done / wall if wall > 0 else 0.0
        total_frames += frames_done
        total_wall += wall
        total_pose_runs += pose_runs

        row = {
            "clip": name,
            "res": f"{w}x{h}",
            "src_fps": src_fps,
            "frames": frames_done,
            "wall_s": wall,
            "fps": fps,
            "person_frames": person_frames,
            "vehicle_frames": vehicle_frames,
            "pose_runs": pose_runs,
            "unique_tracks": len(track_ids),
        }
        results_summary.append(row)
        print(
            f"[OK] {name} | {row['res']} | {frames_done}f in {wall:.2f}s "
            f"({fps:.1f} FPS) | person_f={person_frames} | vehicle_f={vehicle_frames} "
            f"| pose_runs={pose_runs} | tracks={len(track_ids)}"
        )

    overall_fps = total_frames / total_wall if total_wall > 0 else 0.0
    print("\n=== SUMMARY ===")
    print(f"Device: {device}")
    print(f"Clips tested: {len(results_summary)}")
    print(f"Total frames: {total_frames} | Total wall time: {total_wall:.2f}s | Overall FPS: {overall_fps:.2f}")
    print(f"Pose runs triggered: {total_pose_runs}/{total_frames} frames ({(total_pose_runs/max(total_frames,1))*100:.1f}%)")


if __name__ == "__main__":
    main()
