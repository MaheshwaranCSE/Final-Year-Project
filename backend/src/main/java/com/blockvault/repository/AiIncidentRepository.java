package com.blockvault.repository;

import com.blockvault.entity.AiIncidentEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

public interface AiIncidentRepository extends JpaRepository<AiIncidentEntity, Long> {

    Optional<AiIncidentEntity> findByEventId(String eventId);

    boolean existsByEventId(String eventId);

    @Query("SELECT i FROM AiIncidentEntity i WHERE " +
            "(:severity IS NULL OR i.severity = :severity) AND " +
            "(:status IS NULL OR i.status = :status) AND " +
            "(:cameraId IS NULL OR i.cameraId = :cameraId) AND " +
            "(:fromTime IS NULL OR i.startTime >= :fromTime) AND " +
            "(:toTime IS NULL OR i.startTime <= :toTime) " +
            "ORDER BY i.startTime DESC")
    List<AiIncidentEntity> searchIncidents(
            @Param("severity") Integer severity,
            @Param("status") String status,
            @Param("cameraId") String cameraId,
            @Param("fromTime") Instant fromTime,
            @Param("toTime") Instant toTime
    );

    List<AiIncidentEntity> findByCreatedAtBefore(Instant cutoff);
}
