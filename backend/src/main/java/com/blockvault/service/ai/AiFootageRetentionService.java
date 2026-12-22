package com.blockvault.service.ai;

import com.blockvault.entity.AiIncidentEntity;
import com.blockvault.repository.AiIncidentRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;

/**
 * Deletes AI incident snapshots/clips older than the configured retention period.
 */
@Service
public class AiFootageRetentionService {

    private static final Logger log = LoggerFactory.getLogger(AiFootageRetentionService.class);

    @Value("${app.ai-detector.retention-days:30}")
    private int retentionDays;

    @Value("${app.ai-detector.storage-dir:./data/ai-incidents}")
    private String storageDir;

    @Autowired
    private AiIncidentRepository aiIncidentRepository;

    @Scheduled(cron = "0 0 3 * * *") // Daily at 03:00
    public void purgeExpiredFootage() {
        if (retentionDays <= 0) {
            return;
        }
        Instant cutoff = Instant.now().minus(retentionDays, ChronoUnit.DAYS);
        List<AiIncidentEntity> expired = aiIncidentRepository.findByCreatedAtBefore(cutoff);
        Path base = Paths.get(storageDir).toAbsolutePath().normalize();

        int deletedFiles = 0;
        for (AiIncidentEntity inc : expired) {
            deletedFiles += deleteIfInside(base, inc.getSnapshotPath());
            deletedFiles += deleteIfInside(base, inc.getClipPath());
            inc.setSnapshotPath(null);
            inc.setClipPath(null);
            aiIncidentRepository.save(inc);
        }
        if (deletedFiles > 0) {
            log.info("Retention cleanup purged {} expired AI footage file(s) older than {} days.", deletedFiles, retentionDays);
        }
    }

    private int deleteIfInside(Path base, String rawPath) {
        if (rawPath == null || rawPath.isBlank()) {
            return 0;
        }
        try {
            Path target = Paths.get(rawPath).toAbsolutePath().normalize();
            if (target.startsWith(base) && Files.exists(target)) {
                Files.delete(target);
                return 1;
            }
        } catch (Exception e) {
            log.warn("Failed to purge expired footage {}: {}", rawPath, e.getMessage());
        }
        return 0;
    }
}
