package com.blockvault.repository;

import com.blockvault.entity.IamAuditLogEntity;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface IamAuditLogRepository extends JpaRepository<IamAuditLogEntity, Long> {
    List<IamAuditLogEntity> findAllByOrderByTimestampDesc();
    Page<IamAuditLogEntity> findAllByOrderByTimestampDesc(Pageable pageable);
    List<IamAuditLogEntity> findByTargetEmailOrderByTimestampDesc(String targetEmail);
}
