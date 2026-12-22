package com.blockvault.entity;

import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.Instant;

/**
 * AI-detected real-time incident record (falls, weapons, violence, collisions).
 * Kept separate from CameraIncidentEntity (camera health/obstruction alerts).
 * Labels must always use "Suspected ..." framing — never confirm a crime.
 */
@Entity
@Table(name = "ai_incidents", indexes = {
        @Index(name = "idx_ai_incidents_event_id", columnList = "eventId", unique = true),
        @Index(name = "idx_ai_incidents_start_time", columnList = "startTime"),
        @Index(name = "idx_ai_incidents_severity_status", columnList = "severity,status")
})
@Data
@NoArgsConstructor
@AllArgsConstructor
public class AiIncidentEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    /** Unique event ID supplied by the Python detector for idempotent retries. */
    @Column(nullable = false, unique = true, length = 128)
    private String eventId;

    /** e.g., FALL, WEAPON, VIOLENCE, COLLISION */
    @Column(nullable = false, length = 64)
    private String category;

    /** 1 = suspected violent crime, 2 = suspected accident */
    @Column(nullable = false)
    private int severity;

    /** Human-readable label — always starts with "Suspected ...". */
    @Column(nullable = false, length = 256)
    private String label;

    @Column(nullable = false)
    private double confidence;

    /** UTC timestamp of the first frame of the detected event. */
    @Column(nullable = false)
    private Instant startTime;

    /** UTC timestamp of the last frame of the detected event. */
    private Instant endTime;

    /** VIDEO_POSITION (recorded file) or FRAME_RECEIVED_UTC (live stream, includes network delay). */
    @Column(nullable = false, length = 32)
    private String timestampSource = "FRAME_RECEIVED_UTC";

    @Column(nullable = false, length = 128)
    private String cameraId;

    @Column(length = 256)
    private String cameraLocation;

    /** JSON array of detected objects with bounding boxes and track IDs. */
    @Column(columnDefinition = "CLOB")
    private String detectedObjectsJson;

    @Column(nullable = false)
    private int peopleCount;

    @Column(length = 1024)
    private String snapshotPath;

    @Column(length = 1024)
    private String clipPath;

    @Column(length = 64)
    private String snapshotSha256;

    @Column(length = 64)
    private String clipSha256;

    @Column(nullable = false, length = 128)
    private String modelName;

    @Column(nullable = false, length = 64)
    private String modelVersion;

    /** NEW, CONFIRMED, FALSE_ALARM */
    @Column(nullable = false, length = 32)
    private String status = "NEW";

    @Column(length = 128)
    private String reviewedBy;

    private Instant reviewedAt;

    @Column(length = 2048)
    private String notes;

    @Column(nullable = false)
    private Instant createdAt = Instant.now();
}
