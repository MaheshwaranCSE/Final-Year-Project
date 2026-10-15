package com.blockvault.repository;

import com.blockvault.entity.PermissionEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

@Repository
public interface PermissionRepository extends JpaRepository<PermissionEntity, Long> {
    Optional<PermissionEntity> findByPermissionKey(String permissionKey);
    boolean existsByPermissionKey(String permissionKey);
    List<PermissionEntity> findByModuleOrderByPermissionKeyAsc(String module);
    List<PermissionEntity> findAllByPermissionKeyIn(Collection<String> permissionKeys);
}
