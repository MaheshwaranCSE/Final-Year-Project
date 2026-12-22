package com.blockvault.service.ai;

import com.blockvault.entity.AiIncidentEntity;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.io.IOException;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CopyOnWriteArrayList;

/**
 * Server-Sent Events (SseEmitter) broadcaster for real-time AI incident alerts.
 * One-way server -> browser push, authenticated via short-lived token.
 */
@Service
public class AiIncidentSseService {

    private static final Logger log = LoggerFactory.getLogger(AiIncidentSseService.class);
    private static final long EMITTER_TIMEOUT_MS = 30L * 60L * 1000L; // 30 minutes

    private final List<SseEmitter> emitters = new CopyOnWriteArrayList<>();

    public SseEmitter register() {
        SseEmitter emitter = new SseEmitter(EMITTER_TIMEOUT_MS);
        emitters.add(emitter);

        emitter.onCompletion(() -> emitters.remove(emitter));
        emitter.onTimeout(() -> {
            emitters.remove(emitter);
            emitter.complete();
        });
        emitter.onError(ex -> emitters.remove(emitter));

        try {
            emitter.send(SseEmitter.event()
                    .name("connected")
                    .data(Map.of("status", "connected")));
        } catch (IOException e) {
            emitters.remove(emitter);
        }
        return emitter;
    }

    public void broadcastIncident(AiIncidentEntity incident) {
        Map<String, Object> payload = Map.ofEntries(
                Map.entry("eventId", incident.getEventId()),
                Map.entry("category", incident.getCategory()),
                Map.entry("severity", incident.getSeverity()),
                Map.entry("label", incident.getLabel()),
                Map.entry("confidence", incident.getConfidence()),
                Map.entry("startTime", incident.getStartTime().toString()),
                Map.entry("cameraId", incident.getCameraId()),
                Map.entry("cameraLocation", incident.getCameraLocation() != null ? incident.getCameraLocation() : ""),
                Map.entry("status", incident.getStatus())
        );

        for (SseEmitter emitter : emitters) {
            try {
                emitter.send(SseEmitter.event()
                        .name("incident")
                        .data(payload));
            } catch (Exception e) {
                log.debug("Removing dead SSE emitter: {}", e.getMessage());
                emitters.remove(emitter);
            }
        }
    }

    public void broadcastEvidenceAttached(AiIncidentEntity incident) {
        Map<String, Object> payload = Map.of(
                "eventId", incident.getEventId(),
                "hasSnapshot", incident.getSnapshotPath() != null && !incident.getSnapshotPath().isBlank(),
                "hasClip", incident.getClipPath() != null && !incident.getClipPath().isBlank()
        );
        for (SseEmitter emitter : emitters) {
            try {
                emitter.send(SseEmitter.event()
                        .name("evidence_attached")
                        .data(payload));
            } catch (Exception e) {
                emitters.remove(emitter);
            }
        }
    }
}
