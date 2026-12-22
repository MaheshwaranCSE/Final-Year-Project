package com.blockvault.dto;

import jakarta.validation.constraints.*;
import lombok.Data;

import java.time.Instant;

public class AiIncidentDtos {

    @Data
    public static class InternalCameraDto {
        private String cameraId;
        private String name;
        private String location;
        private String streamUrl;
        private String sourceType;
        private boolean enabled;

        public InternalCameraDto(String cameraId, String name, String location,
                                 String streamUrl, String sourceType, boolean enabled) {
            this.cameraId = cameraId;
            this.name = name;
            this.location = location;
            this.streamUrl = streamUrl;
            this.sourceType = sourceType;
            this.enabled = enabled;
        }
    }

    @Data
    public static class CreateIncidentRequest {
        @NotBlank
        private String eventId;
        @NotBlank
        private String category;
        @Min(1)
        @Max(2)
        private int severity;
        @NotBlank
        private String label;
        @DecimalMin("0.0")
        @DecimalMax("1.0")
        private double confidence;
        @NotNull
        private Instant startTime;
        private Instant endTime;
        private String timestampSource = "FRAME_RECEIVED_UTC";
        @NotBlank
        private String cameraId;
        private String cameraLocation;
        private String detectedObjectsJson;
        @Min(0)
        private int peopleCount;
        @NotBlank
        private String modelName;
        @NotBlank
        private String modelVersion;
    }

    @Data
    public static class AttachEvidenceRequest {
        private Instant endTime;
        private String snapshotPath;
        private String clipPath;
        private String snapshotSha256;
        private String clipSha256;
    }

    @Data
    public static class ReviewIncidentRequest {
        @NotBlank
        @Pattern(regexp = "CONFIRMED|FALSE_ALARM", message = "Status must be CONFIRMED or FALSE_ALARM")
        private String status;
        private String notes;
    }
}
