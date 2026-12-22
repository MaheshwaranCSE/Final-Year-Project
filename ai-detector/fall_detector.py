"""
Multi-frame Fall Transition Detector over ByteTrack IDs + YOLOv8-pose keypoints.

Design principles (per Phase 1 spec):
  1. Require an UPRIGHT baseline within the recent lookback window.
  2. Detect a RAPID transition from upright to horizontal/on-the-ground
     (vertical drop ratio + torso angle / aspect ratio shift within max_transition_seconds).
     -> Sitting, bending, or deliberately lying down slowly do NOT trigger.
  3. Require the person to STAY DOWN briefly (stay_down_seconds & min_confirm_frames).
  4. Record start_ts = first frame of the detected drop transition (NOT confirmation time).
  5. Enforce per-camera cooldown so one event creates one incident, not hundreds.
  6. Always label as "Suspected Fall".
"""

import collections
import math
from dataclasses import dataclass, field
from typing import Deque, Dict, List, Optional, Tuple

from config import DetectorConfig

# COCO 17-keypoint indices used by YOLOv8-pose
L_SHOULDER, R_SHOULDER = 5, 6
L_HIP, R_HIP = 11, 12


@dataclass
class PoseObservation:
    ts: float
    bbox: Tuple[float, float, float, float]  # x1, y1, x2, y2
    det_conf: float
    center_y: float
    height: float
    width: float
    aspect_ratio: float          # width / height
    torso_angle_deg: float       # 0 = vertical/upright, 90 = horizontal


@dataclass
class TrackFallState:
    history: Deque[PoseObservation] = field(default_factory=lambda: collections.deque(maxlen=150))
    state: str = "UPRIGHT_MONITOR"  # UPRIGHT_MONITOR -> FALL_CANDIDATE -> REPORTED
    transition_start_ts: Optional[float] = None
    candidate_start_ts: Optional[float] = None
    candidate_frames: int = 0
    baseline_height: float = 0.0
    baseline_center_y: float = 0.0
    peak_conf: float = 0.0
    last_bbox: Tuple[float, float, float, float] = (0.0, 0.0, 0.0, 0.0)


@dataclass
class FallEvent:
    track_id: int
    label: str
    category: str
    severity: int
    confidence: float
    start_ts: float     # first frame of the drop transition
    confirm_ts: float   # frame when stay-down confirmation completed
    bbox: Tuple[float, float, float, float]
    people_count: int


def compute_torso_angle_deg(keypoints_xy, keypoints_conf, min_conf: float, fallback_aspect: float) -> float:
    """
    Returns angle of the torso vector (mid-shoulder -> mid-hip) relative to vertical (0..90 deg).
    0 deg = perfectly upright, 90 deg = perfectly horizontal.
    Falls back to bounding-box aspect ratio if keypoints are low confidence.
    """
    if keypoints_xy is not None and keypoints_conf is not None and len(keypoints_xy) >= 13:
        s_valid = keypoints_conf[L_SHOULDER] >= min_conf and keypoints_conf[R_SHOULDER] >= min_conf
        h_valid = keypoints_conf[L_HIP] >= min_conf and keypoints_conf[R_HIP] >= min_conf
        if s_valid and h_valid:
            sx = (keypoints_xy[L_SHOULDER][0] + keypoints_xy[R_SHOULDER][0]) / 2.0
            sy = (keypoints_xy[L_SHOULDER][1] + keypoints_xy[R_SHOULDER][1]) / 2.0
            hx = (keypoints_xy[L_HIP][0] + keypoints_xy[R_HIP][0]) / 2.0
            hy = (keypoints_xy[L_HIP][1] + keypoints_xy[R_HIP][1]) / 2.0
            dx = abs(hx - sx)
            dy = abs(hy - sy)
            if dx + dy > 1.0:
                return math.degrees(math.atan2(dx, max(dy, 1e-3)))
    # Fallback estimate from bbox aspect ratio (width/height)
    return min(90.0, max(0.0, math.degrees(math.atan2(fallback_aspect, 1.0))))


class FallRuleDetector:
    """Per-camera multi-frame fall transition state machine."""

    def __init__(self, config: DetectorConfig):
        self.cfg = config
        self._tracks: Dict[int, TrackFallState] = {}
        self._last_alert_ts: Optional[float] = None

    def reset(self) -> None:
        self._tracks.clear()
        self._last_alert_ts = None

    def _is_upright(self, obs: PoseObservation) -> bool:
        return (
            obs.torso_angle_deg <= self.cfg.upright_angle_max_deg
            and obs.aspect_ratio <= self.cfg.upright_aspect_max
        )

    def _is_horizontal(self, obs: PoseObservation) -> bool:
        return (
            obs.torso_angle_deg >= self.cfg.horizontal_angle_min_deg
            or obs.aspect_ratio >= self.cfg.horizontal_aspect_min
        )

    def update(
        self,
        ts: float,
        track_id: int,
        bbox: Tuple[float, float, float, float],
        det_conf: float,
        keypoints_xy=None,
        keypoints_conf=None,
        people_count: int = 1,
    ) -> Optional[FallEvent]:
        x1, y1, x2, y2 = bbox
        width = max(1.0, x2 - x1)
        height = max(1.0, y2 - y1)
        center_y = (y1 + y2) / 2.0
        aspect = width / height
        angle = compute_torso_angle_deg(keypoints_xy, keypoints_conf, self.cfg.keypoint_conf_min, aspect)

        obs = PoseObservation(
            ts=ts,
            bbox=bbox,
            det_conf=det_conf,
            center_y=center_y,
            height=height,
            width=width,
            aspect_ratio=aspect,
            torso_angle_deg=angle,
        )

        st = self._tracks.setdefault(track_id, TrackFallState())
        st.history.append(obs)
        st.last_bbox = bbox

        # Prune observations older than baseline window + stay_down
        keep_after = ts - (self.cfg.baseline_window_seconds + self.cfg.stay_down_seconds + 2.0)
        while st.history and st.history[0].ts < keep_after:
            st.history.popleft()

        # Respect cooldown so one event = one incident
        if self._last_alert_ts is not None and (ts - self._last_alert_ts) < self.cfg.cooldown_seconds:
            return None

        if st.state == "REPORTED":
            # Reset once person stands upright again
            if self._is_upright(obs):
                st.state = "UPRIGHT_MONITOR"
                st.candidate_frames = 0
                st.transition_start_ts = None
                st.candidate_start_ts = None
            return None

        if st.state == "UPRIGHT_MONITOR":
            if self._is_horizontal(obs):
                # Look back for a recent upright baseline within baseline_window_seconds
                upright_obs = [
                    h for h in st.history
                    if h.ts < ts
                    and (ts - h.ts) <= self.cfg.baseline_window_seconds
                    and self._is_upright(h)
                ]
                if not upright_obs:
                    return None

                # Most recent upright frame marks the start of the transition
                baseline = upright_obs[-1]
                transition_dt = ts - baseline.ts
                if transition_dt > self.cfg.max_transition_seconds or transition_dt <= 0.0:
                    # Too slow -> deliberate lying down, sitting, or bending
                    return None

                drop_px = obs.center_y - baseline.center_y
                drop_ratio = drop_px / max(baseline.height, 1.0)
                if drop_ratio < self.cfg.min_drop_ratio:
                    # Not a meaningful downward drop (e.g., turning sideways or slight bend)
                    return None

                st.state = "FALL_CANDIDATE"
                st.transition_start_ts = baseline.ts
                st.candidate_start_ts = ts
                st.candidate_frames = 1
                st.baseline_height = baseline.height
                st.baseline_center_y = baseline.center_y
                st.peak_conf = det_conf
            return None

        if st.state == "FALL_CANDIDATE":
            if not self._is_horizontal(obs):
                # Person got right back up / was just bending briefly
                st.state = "UPRIGHT_MONITOR"
                st.candidate_frames = 0
                st.transition_start_ts = None
                st.candidate_start_ts = None
                return None

            st.candidate_frames += 1
            st.peak_conf = max(st.peak_conf, det_conf)
            down_duration = ts - (st.candidate_start_ts or ts)

            if down_duration >= self.cfg.stay_down_seconds and st.candidate_frames >= self.cfg.min_confirm_frames:
                # Composite confidence grounded in detection conf, drop magnitude, and angle
                angle_score = min(1.0, obs.torso_angle_deg / 80.0)
                drop_score = min(1.0, max(0.0, (obs.center_y - st.baseline_center_y) / max(st.baseline_height * 0.5, 1.0)))
                conf = round(min(0.99, 0.5 * st.peak_conf + 0.25 * angle_score + 0.25 * drop_score), 3)

                if conf < self.cfg.min_confidence:
                    st.state = "UPRIGHT_MONITOR"
                    return None

                start_ts = st.transition_start_ts or st.candidate_start_ts or ts
                st.state = "REPORTED"
                self._last_alert_ts = ts
                return FallEvent(
                    track_id=track_id,
                    label="Suspected Fall",
                    category="FALL",
                    severity=2,
                    confidence=conf,
                    start_ts=start_ts,
                    confirm_ts=ts,
                    bbox=bbox,
                    people_count=people_count,
                )
        return None
