package com.blockvault.controller;

import com.blockvault.dto.AiIncidentDtos;
import com.blockvault.entity.AiIncidentEntity;
import com.blockvault.repository.AiIncidentRepository;
import com.blockvault.service.ai.AiIncidentSseService;
import com.blockvault.service.security.AiMediaTokenService;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * Authenticated user-facing endpoints for AI-detected incidents.
 * Snapshots, clips, and the SSE stream are authorized via short-lived HMAC tokens.
 */
@RestController
@RequestMapping("/api/ai-incidents")
public class AiIncidentController {

    @Value("${app.ai-detector.storage-dir:./data/ai-incidents}")
    private String storageDir;

    @Autowired
    private AiIncidentRepository aiIncidentRepository;

    @Autowired
    private AiMediaTokenService mediaTokenService;

    @Autowired
    private AiIncidentSseService sseService;

    @GetMapping
    @PreAuthorize("hasAuthority('camera:view') or hasAuthority('incident:acknowledge')")
    public ResponseEntity<List<AiIncidentEntity>> listIncidents(
            @RequestParam(required = false) Integer severity,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String cameraId,
            @RequestParam(required = false) String from,
            @RequestParam(required = false) String to) {

        Instant fromTime = (from != null && !from.isBlank()) ? Instant.parse(from) : null;
        Instant toTime = (to != null && !to.isBlank()) ? Instant.parse(to) : null;
        String normalizedStatus = (status != null && !status.isBlank()) ? status.toUpperCase() : null;
        String normalizedCam = (cameraId != null && !cameraId.isBlank()) ? cameraId : null;

        return ResponseEntity.ok(
                aiIncidentRepository.searchIncidents(severity, normalizedStatus, normalizedCam, fromTime, toTime)
        );
    }

    @GetMapping("/{eventId}")
    @PreAuthorize("hasAuthority('camera:view') or hasAuthority('incident:acknowledge')")
    public ResponseEntity<?> getIncident(@PathVariable String eventId) {
        return aiIncidentRepository.findByEventId(eventId)
                .<ResponseEntity<?>>map(ResponseEntity::ok)
                .orElseGet(() -> ResponseEntity.notFound().build());
    }

    @PostMapping("/{eventId}/review")
    @PreAuthorize("hasAuthority('incident:acknowledge')")
    public ResponseEntity<?> reviewIncident(
            @PathVariable String eventId,
            @Valid @RequestBody AiIncidentDtos.ReviewIncidentRequest req,
            Authentication authentication) {

        Optional<AiIncidentEntity> opt = aiIncidentRepository.findByEventId(eventId);
        if (opt.isEmpty()) {
            return ResponseEntity.notFound().build();
        }

        AiIncidentEntity entity = opt.get();
        entity.setStatus(req.getStatus().toUpperCase());
        entity.setReviewedBy(authentication != null ? authentication.getName() : "unknown");
        entity.setReviewedAt(Instant.now());
        if (req.getNotes() != null) {
            entity.setNotes(req.getNotes());
        }
        return ResponseEntity.ok(aiIncidentRepository.save(entity));
    }

    @GetMapping("/{eventId}/media-token")
    @PreAuthorize("hasAuthority('camera:view') or hasAuthority('incident:acknowledge')")
    public ResponseEntity<?> issueMediaToken(@PathVariable String eventId, Authentication authentication) {
        if (!aiIncidentRepository.existsByEventId(eventId)) {
            return ResponseEntity.notFound().build();
        }
        String username = authentication != null ? authentication.getName() : "anonymous";
        String token = mediaTokenService.generateMediaToken(eventId, username);
        return ResponseEntity.ok(Map.of(
                "eventId", eventId,
                "token", token,
                "expiresInSeconds", 120
        ));
    }

    @GetMapping("/events/token")
    @PreAuthorize("hasAuthority('camera:view') or hasAuthority('incident:acknowledge')")
    public ResponseEntity<?> issueSseToken(Authentication authentication) {
        String username = authentication != null ? authentication.getName() : "anonymous";
        String token = mediaTokenService.generateSseToken(username);
        return ResponseEntity.ok(Map.of(
                "token", token,
                "expiresInSeconds", 300
        ));
    }

    /**
     * Authenticated Server-Sent Events (SseEmitter) alert stream.
     * Uses short-lived token query param because browser EventSource cannot set Authorization headers.
     */
    @GetMapping(value = "/events/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public ResponseEntity<SseEmitter> streamEvents(@RequestParam String token) {
        if (!mediaTokenService.validateSseToken(token)) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }
        return ResponseEntity.ok()
                .header(HttpHeaders.CACHE_CONTROL, "no-cache, no-store, must-revalidate")
                .body(sseService.register());
    }

    @GetMapping("/{eventId}/snapshot")
    public ResponseEntity<Resource> getSnapshot(
            @PathVariable String eventId,
            @RequestParam String token) {
        if (!mediaTokenService.validateMediaToken(token, eventId)) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }
        return serveEvidenceFile(eventId, true, MediaType.IMAGE_JPEG);
    }

    @GetMapping("/{eventId}/clip")
    public ResponseEntity<Resource> getClip(
            @PathVariable String eventId,
            @RequestParam String token) {
        if (!mediaTokenService.validateMediaToken(token, eventId)) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }
        return serveEvidenceFile(eventId, false, MediaType.valueOf("video/mp4"));
    }

    private ResponseEntity<Resource> serveEvidenceFile(String eventId, boolean snapshot, MediaType mediaType) {
        Optional<AiIncidentEntity> opt = aiIncidentRepository.findByEventId(eventId);
        if (opt.isEmpty()) {
            return ResponseEntity.notFound().build();
        }
        String rawPath = snapshot ? opt.get().getSnapshotPath() : opt.get().getClipPath();
        if (rawPath == null || rawPath.isBlank()) {
            return ResponseEntity.notFound().build();
        }

        // Prevent path traversal outside configured storageDir
        Path base = Paths.get(storageDir).toAbsolutePath().normalize();
        Path resolved = Paths.get(rawPath).toAbsolutePath().normalize();
        if (!resolved.startsWith(base) || !Files.isRegularFile(resolved)) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).build();
        }

        Resource resource = new FileSystemResource(resolved);
        return ResponseEntity.ok()
                .contentType(mediaType)
                .header(HttpHeaders.CACHE_CONTROL, "private, max-age=60")
                .body(resource);
    }
}
