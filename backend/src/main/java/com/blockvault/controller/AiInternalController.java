package com.blockvault.controller;

import com.blockvault.dto.AiIncidentDtos;
import com.blockvault.entity.AiIncidentEntity;
import com.blockvault.entity.CameraSourceEntity;
import com.blockvault.repository.AiIncidentRepository;
import com.blockvault.repository.CameraSourceRepository;
import com.blockvault.service.ai.AiIncidentSseService;
import jakarta.validation.Valid;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * Internal endpoints called strictly by the Python AI detector service.
 * Authenticated via X-Service-Token header (constant-time comparison).
 */
@RestController
@RequestMapping("/api/internal/ai")
public class AiInternalController {

    private static final Logger log = LoggerFactory.getLogger(AiInternalController.class);

    @Value("${app.ai-detector.service-token:}")
    private String configuredServiceToken;

    @Autowired
    private CameraSourceRepository cameraSourceRepository;

    @Autowired
    private AiIncidentRepository aiIncidentRepository;

    @Autowired
    private AiIncidentSseService sseService;

    private boolean isAuthorized(String providedToken) {
        if (configuredServiceToken == null || configuredServiceToken.isBlank()) {
            log.warn("AI detector internal endpoint called, but AI_DETECTOR_SERVICE_TOKEN is not configured.");
            return false;
        }
        if (providedToken == null || providedToken.isBlank()) {
            return false;
        }
        return MessageDigest.isEqual(
                configuredServiceToken.getBytes(StandardCharsets.UTF_8),
                providedToken.getBytes(StandardCharsets.UTF_8)
        );
    }

    /**
     * Provides camera URL, ID, and location from camera_sources so the Python
     * service never opens the H2 database file directly.
     */
    @GetMapping("/cameras")
    public ResponseEntity<?> listEnabledCameras(
            @RequestHeader(value = "X-Service-Token", required = false) String token) {
        if (!isAuthorized(token)) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Invalid service token"));
        }

        List<AiIncidentDtos.InternalCameraDto> cameras = cameraSourceRepository.findByEnabledTrue().stream()
                .map(c -> new AiIncidentDtos.InternalCameraDto(
                        c.getCameraId(),
                        c.getName(),
                        c.getLocation(),
                        c.getStreamUrl(),
                        c.getSourceType(),
                        c.isEnabled()
                ))
                .toList();

        return ResponseEntity.ok(cameras);
    }

    /**
     * Idempotent incident creation keyed by unique eventId.
     * Emits SSE alert only when a new record is actually created.
     */
    @PostMapping("/incidents")
    public ResponseEntity<?> createIncident(
            @RequestHeader(value = "X-Service-Token", required = false) String token,
            @Valid @RequestBody AiIncidentDtos.CreateIncidentRequest req) {
        if (!isAuthorized(token)) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Invalid service token"));
        }

        Optional<AiIncidentEntity> existing = aiIncidentRepository.findByEventId(req.getEventId());
        if (existing.isPresent()) {
            return ResponseEntity.ok(Map.of(
                    "duplicate", true,
                    "incident", existing.get()
            ));
        }

        AiIncidentEntity entity = new AiIncidentEntity();
        entity.setEventId(req.getEventId());
        entity.setCategory(req.getCategory().toUpperCase());
        entity.setSeverity(req.getSeverity());
        // Safety guard: enforce "Suspected ..." framing
        String label = req.getLabel().trim();
        if (!label.toLowerCase().startsWith("suspected")) {
            label = "Suspected " + label;
        }
        entity.setLabel(label);
        entity.setConfidence(req.getConfidence());
        entity.setStartTime(req.getStartTime());
        entity.setEndTime(req.getEndTime());
        entity.setTimestampSource(req.getTimestampSource() != null ? req.getTimestampSource() : "FRAME_RECEIVED_UTC");
        entity.setCameraId(req.getCameraId());
        entity.setCameraLocation(req.getCameraLocation());
        entity.setDetectedObjectsJson(req.getDetectedObjectsJson());
        entity.setPeopleCount(req.getPeopleCount());
        entity.setModelName(req.getModelName());
        entity.setModelVersion(req.getModelVersion());
        entity.setStatus("NEW");
        entity.setCreatedAt(Instant.now());

        AiIncidentEntity saved = aiIncidentRepository.save(entity);
        log.info("Created AI incident {} ({}) for camera {}", saved.getEventId(), saved.getLabel(), saved.getCameraId());
        sseService.broadcastIncident(saved);

        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of(
                "duplicate", false,
                "incident", saved
        ));
    }

    /**
     * Attaches snapshot and H.264 clip paths + SHA-256 hashes once encoded on disk.
     */
    @PatchMapping("/incidents/{eventId}/evidence")
    public ResponseEntity<?> attachEvidence(
            @RequestHeader(value = "X-Service-Token", required = false) String token,
            @PathVariable String eventId,
            @RequestBody AiIncidentDtos.AttachEvidenceRequest req) {
        if (!isAuthorized(token)) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Invalid service token"));
        }

        Optional<AiIncidentEntity> opt = aiIncidentRepository.findByEventId(eventId);
        if (opt.isEmpty()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", "Incident not found"));
        }

        AiIncidentEntity entity = opt.get();
        if (req.getEndTime() != null) {
            entity.setEndTime(req.getEndTime());
        }
        if (req.getSnapshotPath() != null && !req.getSnapshotPath().isBlank()) {
            entity.setSnapshotPath(req.getSnapshotPath());
        }
        if (req.getClipPath() != null && !req.getClipPath().isBlank()) {
            entity.setClipPath(req.getClipPath());
        }
        if (req.getSnapshotSha256() != null && !req.getSnapshotSha256().isBlank()) {
            entity.setSnapshotSha256(req.getSnapshotSha256());
        }
        if (req.getClipSha256() != null && !req.getClipSha256().isBlank()) {
            entity.setClipSha256(req.getClipSha256());
        }

        AiIncidentEntity saved = aiIncidentRepository.save(entity);
        sseService.broadcastEvidenceAttached(saved);
        return ResponseEntity.ok(saved);
    }
}
