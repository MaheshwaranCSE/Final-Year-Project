"""
Environment-driven configuration for the BlockVault AI Incident Detector.
No credentials or secrets are hardcoded here for production use.
"""

import os
from dataclasses import dataclass


@dataclass
class DetectorConfig:
    # Spring Boot backend
    backend_url: str = os.getenv("BACKEND_URL", "http://127.0.0.1:8080")
    service_token: str = os.getenv("AI_DETECTOR_SERVICE_TOKEN", "bv_ai_dev_change_me_in_prod")
    camera_poll_seconds: float = float(os.getenv("CAMERA_POLL_SECONDS", "30"))

    # Storage & retention
    storage_dir: str = os.getenv("AI_INCIDENT_STORAGE_DIR", "../backend/data/ai-incidents")
    queue_file: str = os.getenv("AI_DETECTOR_QUEUE_FILE", "./data/pending_events.jsonl")
    retention_days: int = int(os.getenv("AI_FOOTAGE_RETENTION_DAYS", "30"))

    # Rolling buffer & clips
    pre_event_seconds: float = float(os.getenv("PRE_EVENT_SECONDS", "10.0"))
    post_event_seconds: float = float(os.getenv("POST_EVENT_SECONDS", "10.0"))
    buffer_jpeg_quality: int = int(os.getenv("BUFFER_JPEG_QUALITY", "80"))
    max_buffer_fps: float = float(os.getenv("MAX_BUFFER_FPS", "15.0"))

    # Models
    det_model_path: str = os.getenv("YOLO_DET_MODEL", "yolov8n.pt")
    pose_model_path: str = os.getenv("YOLO_POSE_MODEL", "yolov8n-pose.pt")
    model_version: str = os.getenv("AI_MODEL_VERSION", "yolov8n-fall-rules-v1.0")
    person_conf: float = float(os.getenv("PERSON_CONF_THRESHOLD", "0.35"))
    pose_conf: float = float(os.getenv("POSE_CONF_THRESHOLD", "0.35"))

    # SSRF policy (mirrors backend application.properties)
    allow_lan_ips: bool = os.getenv("ALLOW_LAN_IPS", "true").lower() == "true"

    # Fall transition detection rules (all configurable)
    # 1) Upright baseline requirements
    upright_angle_max_deg: float = float(os.getenv("FALL_UPRIGHT_ANGLE_MAX_DEG", "35.0"))
    upright_aspect_max: float = float(os.getenv("FALL_UPRIGHT_ASPECT_MAX", "0.85"))  # width / height
    # 2) Rapid drop + horizontal angle transition
    horizontal_angle_min_deg: float = float(os.getenv("FALL_HORIZONTAL_ANGLE_MIN_DEG", "55.0"))
    horizontal_aspect_min: float = float(os.getenv("FALL_HORIZONTAL_ASPECT_MIN", "1.15"))
    min_drop_ratio: float = float(os.getenv("FALL_MIN_DROP_RATIO", "0.22"))  # drop relative to baseline height
    max_transition_seconds: float = float(os.getenv("FALL_MAX_TRANSITION_SECONDS", "1.5"))  # rejects slow lying down
    # 3) Stay down confirmation & deduplication
    stay_down_seconds: float = float(os.getenv("FALL_STAY_DOWN_SECONDS", "1.5"))
    min_confirm_frames: int = int(os.getenv("FALL_MIN_CONFIRM_FRAMES", "5"))
    cooldown_seconds: float = float(os.getenv("FALL_COOLDOWN_SECONDS", "30.0"))
    min_confidence: float = float(os.getenv("FALL_MIN_CONFIDENCE", "0.50"))
    keypoint_conf_min: float = float(os.getenv("FALL_KEYPOINT_CONF_MIN", "0.30"))
    # Window to look back for an upright baseline before the transition
    baseline_window_seconds: float = float(os.getenv("FALL_BASELINE_WINDOW_SECONDS", "4.0"))

    # Reconnect policy for live streams
    reconnect_initial_delay: float = float(os.getenv("RECONNECT_INITIAL_DELAY", "1.0"))
    reconnect_max_delay: float = float(os.getenv("RECONNECT_MAX_DELAY", "30.0"))
