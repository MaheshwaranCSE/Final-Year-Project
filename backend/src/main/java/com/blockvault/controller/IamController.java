package com.blockvault.controller;

import com.blockvault.dto.Dtos.MessageResponse;
import com.blockvault.dto.IamDtos.*;
import com.blockvault.service.security.IamService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/iam")
public class IamController {

    @Autowired
    private IamService iamService;

    // --- User Management ---

    @GetMapping("/users")
    @PreAuthorize("hasAuthority('iam:users:read')")
    public ResponseEntity<?> listUsers(
            @RequestParam(required = false) String search,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "50") int size
    ) {
        return ResponseEntity.ok(iamService.listUsers(search, page, size));
    }

    @PostMapping("/users")
    @PreAuthorize("hasAuthority('iam:users:write')")
    public ResponseEntity<?> createUser(
            @RequestBody CreateUserRequest req,
            Authentication authentication,
            HttpServletRequest request
    ) {
        String actor = authentication.getName();
        String ip = extractClientIp(request);
        try {
            Map<String, Object> result = iamService.createUser(req, actor, ip);
            return ResponseEntity.status(HttpStatus.CREATED).body(result);
        } catch (IllegalArgumentException | SecurityException e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }

    @PutMapping("/users/{id}")
    @PreAuthorize("hasAuthority('iam:users:write')")
    public ResponseEntity<?> updateUser(
            @PathVariable Long id,
            @RequestBody UpdateUserRequest req,
            Authentication authentication,
            HttpServletRequest request
    ) {
        String actor = authentication.getName();
        String ip = extractClientIp(request);
        try {
            UserSummaryDto updated = iamService.updateUser(id, req, actor, ip);
            return ResponseEntity.ok(updated);
        } catch (IllegalArgumentException | IllegalStateException | SecurityException e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }

    @PatchMapping("/users/{id}/status")
    @PreAuthorize("hasAuthority('iam:users:write')")
    public ResponseEntity<?> setUserStatus(
            @PathVariable Long id,
            @RequestBody Map<String, String> body,
            Authentication authentication,
            HttpServletRequest request
    ) {
        String status = body.get("status");
        if (status == null || status.isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("message", "Status field is required."));
        }
        String actor = authentication.getName();
        String ip = extractClientIp(request);
        try {
            UserSummaryDto updated = iamService.setUserStatus(id, status, actor, ip);
            return ResponseEntity.ok(updated);
        } catch (IllegalArgumentException | IllegalStateException e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }

    @PostMapping("/users/{id}/reset-password")
    @PreAuthorize("hasAuthority('iam:users:write')")
    public ResponseEntity<?> resetPassword(
            @PathVariable Long id,
            Authentication authentication,
            HttpServletRequest request
    ) {
        String actor = authentication.getName();
        String ip = extractClientIp(request);
        try {
            Map<String, String> result = iamService.resetPassword(id, actor, ip);
            return ResponseEntity.ok(result);
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }

    // --- Role Management ---

    @GetMapping("/roles")
    @PreAuthorize("hasAuthority('iam:roles:read')")
    public ResponseEntity<?> listRoles() {
        return ResponseEntity.ok(iamService.listRoles());
    }

    @PostMapping("/roles")
    @PreAuthorize("hasAuthority('iam:roles:write')")
    public ResponseEntity<?> createRole(
            @RequestBody CreateRoleRequest req,
            Authentication authentication,
            HttpServletRequest request
    ) {
        String actor = authentication.getName();
        String ip = extractClientIp(request);
        try {
            RoleDto created = iamService.createRole(req, actor, ip);
            return ResponseEntity.status(HttpStatus.CREATED).body(created);
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }

    @PutMapping("/roles/{id}")
    @PreAuthorize("hasAuthority('iam:roles:write')")
    public ResponseEntity<?> updateRole(
            @PathVariable Long id,
            @RequestBody UpdateRoleRequest req,
            Authentication authentication,
            HttpServletRequest request
    ) {
        String actor = authentication.getName();
        String ip = extractClientIp(request);
        try {
            RoleDto updated = iamService.updateRole(id, req, actor, ip);
            return ResponseEntity.ok(updated);
        } catch (IllegalArgumentException | IllegalStateException e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }

    @DeleteMapping("/roles/{id}")
    @PreAuthorize("hasAuthority('iam:roles:write')")
    public ResponseEntity<?> deleteRole(
            @PathVariable Long id,
            Authentication authentication,
            HttpServletRequest request
    ) {
        String actor = authentication.getName();
        String ip = extractClientIp(request);
        try {
            iamService.deleteRole(id, actor, ip);
            return ResponseEntity.ok(new MessageResponse("Role deleted successfully."));
        } catch (IllegalArgumentException | IllegalStateException e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }

    // --- Permissions Catalog ---

    @GetMapping("/permissions")
    @PreAuthorize("hasAuthority('iam:roles:read')")
    public ResponseEntity<?> listPermissions() {
        return ResponseEntity.ok(iamService.listPermissions());
    }

    // --- Security & IAM Audit Logs ---

    @GetMapping("/audit-logs")
    @PreAuthorize("hasAuthority('audit:read')")
    public ResponseEntity<?> listAuditLogs(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "50") int size
    ) {
        return ResponseEntity.ok(iamService.listAuditLogs(page, size));
    }

    private String extractClientIp(HttpServletRequest request) {
        String xf = request.getHeader("X-Forwarded-For");
        if (xf != null && !xf.isBlank()) {
            return xf.split(",")[0].trim();
        }
        return request.getRemoteAddr() != null ? request.getRemoteAddr() : "127.0.0.1";
    }
}
