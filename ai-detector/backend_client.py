"""
Authenticated HTTP client for Spring Boot internal AI endpoints.
Fetches camera configs from /api/internal/ai/cameras (never touches H2 directly).
Persists failed incident/evidence payloads to a JSONL retry queue on disk.
"""

import json
import logging
import os
import threading
from typing import Dict, List, Optional

import requests

from config import DetectorConfig

log = logging.getLogger(__name__)


class BackendClient:
    def __init__(self, config: DetectorConfig):
        self.cfg = config
        self.base_url = config.backend_url.rstrip("/")
        self.headers = {
            "X-Service-Token": config.service_token,
            "Content-Type": "application/json",
        }
        self._queue_lock = threading.Lock()
        queue_dir = os.path.dirname(os.path.abspath(config.queue_file))
        os.makedirs(queue_dir, exist_ok=True)

    def fetch_cameras(self) -> List[Dict]:
        url = f"{self.base_url}/api/internal/ai/cameras"
        resp = requests.get(url, headers=self.headers, timeout=10)
        resp.raise_for_status()
        data = resp.json()
        return data if isinstance(data, list) else []

    def create_incident(self, payload: Dict) -> bool:
        url = f"{self.base_url}/api/internal/ai/incidents"
        try:
            resp = requests.post(url, headers=self.headers, json=payload, timeout=10)
            if resp.status_code in (200, 201):
                return True
            log.warning("Backend rejected incident %s (%s): %s", payload.get("eventId"), resp.status_code, resp.text)
        except Exception as e:
            log.warning("Backend unreachable when sending incident %s: %s. Queueing on disk.", payload.get("eventId"), e)
        self._enqueue({"op": "create_incident", "payload": payload})
        return False

    def attach_evidence(self, event_id: str, payload: Dict) -> bool:
        url = f"{self.base_url}/api/internal/ai/incidents/{event_id}/evidence"
        try:
            resp = requests.patch(url, headers=self.headers, json=payload, timeout=10)
            if resp.status_code == 200:
                return True
            log.warning("Backend rejected evidence patch for %s (%s): %s", event_id, resp.status_code, resp.text)
        except Exception as e:
            log.warning("Backend unreachable when attaching evidence for %s: %s. Queueing on disk.", event_id, e)
        self._enqueue({"op": "attach_evidence", "event_id": event_id, "payload": payload})
        return False

    def flush_queue(self) -> int:
        """Attempts to replay queued items from disk. Returns number of items delivered."""
        if not os.path.isfile(self.cfg.queue_file):
            return 0
        with self._queue_lock:
            try:
                with open(self.cfg.queue_file, "r", encoding="utf-8") as f:
                    lines = [ln.strip() for ln in f if ln.strip()]
            except OSError:
                return 0
            if not lines:
                return 0

            remaining = []
            delivered = 0
            for ln in lines:
                try:
                    item = json.loads(ln)
                    op = item.get("op")
                    payload = item.get("payload", {})
                    if op == "create_incident":
                        resp = requests.post(
                            f"{self.base_url}/api/internal/ai/incidents",
                            headers=self.headers,
                            json=payload,
                            timeout=10,
                        )
                        ok = resp.status_code in (200, 201)
                    elif op == "attach_evidence":
                        event_id = item.get("event_id")
                        resp = requests.patch(
                            f"{self.base_url}/api/internal/ai/incidents/{event_id}/evidence",
                            headers=self.headers,
                            json=payload,
                            timeout=10,
                        )
                        ok = resp.status_code == 200
                    else:
                        ok = True  # drop unknown op
                    if ok:
                        delivered += 1
                    else:
                        remaining.append(ln)
                except Exception:
                    remaining.append(ln)

            with open(self.cfg.queue_file, "w", encoding="utf-8") as f:
                for ln in remaining:
                    f.write(ln + "\n")

            if delivered:
                log.info("Flushed %d queued item(s) to backend (%d remaining).", delivered, len(remaining))
            return delivered

    def _enqueue(self, record: Dict) -> None:
        with self._queue_lock:
            with open(self.cfg.queue_file, "a", encoding="utf-8") as f:
                f.write(json.dumps(record) + "\n")
