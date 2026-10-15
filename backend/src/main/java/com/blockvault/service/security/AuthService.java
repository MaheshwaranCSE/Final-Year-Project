package com.blockvault.service.security;

import com.blockvault.dto.IamDtos.*;
import com.blockvault.entity.IamAuditLogEntity;
import com.blockvault.entity.PermissionEntity;
import com.blockvault.entity.RoleEntity;
import com.blockvault.entity.User;
import com.blockvault.repository.IamAuditLogRepository;
import com.blockvault.repository.UserRepository;
import com.blockvault.security.JwtUtils;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.DisabledException;
import org.springframework.security.authentication.LockedException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.*;
import java.util.stream.Collectors;

@Service
public class AuthService {

    // Pre-computed constant-time dummy hash for unknown email defense
    private static final String DUMMY_HASH = "$2a$12$K.lA6yP3m5jE8gM7n1qXbeH1OaB2vC3dE4fG5hI6jK7lM8nO9pQrS";

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private IamAuditLogRepository auditRepo;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private JwtUtils jwtUtils;

    @Transactional(noRollbackFor = {BadCredentialsException.class})
    public AuthResponse login(LoginRequest req, String ipAddress) {
        if (req.getEmail() == null || req.getPassword() == null) {
            throw new BadCredentialsException("Invalid email or password");
        }

        String email = req.getEmail().trim().toLowerCase();
        Optional<User> userOpt = userRepository.findByEmail(email);

        if (userOpt.isEmpty()) {
            // Constant-time comparison work on unknown email (mitigates timing attack enumeration)
            passwordEncoder.matches(req.getPassword(), DUMMY_HASH);
            recordAudit("ANONYMOUS", email, "LOGIN_FAILED", "Failed login for non-existent email account", ipAddress);
            throw new BadCredentialsException("Invalid email or password");
        }

        User user = userOpt.get();

        if (user.isLocked()) {
            recordAudit("ANONYMOUS", email, "LOGIN_BLOCKED_LOCKED", "Login rejected: account is temporarily locked", ipAddress);
            throw new LockedException("Account is temporarily locked due to consecutive failed attempts. Try again later.");
        }

        if (!user.isActive()) {
            recordAudit("ANONYMOUS", email, "LOGIN_BLOCKED_DISABLED", "Login rejected: account is disabled", ipAddress);
            throw new DisabledException("Account is disabled. Contact your system administrator.");
        }

        if (!passwordEncoder.matches(req.getPassword(), user.getPassword())) {
            int attempts = user.getFailedAttempts() + 1;
            user.setFailedAttempts(attempts);

            if (attempts >= 5) {
                user.setLockedUntil(Instant.now().plus(15, ChronoUnit.MINUTES));
                recordAudit("SYSTEM", email, "ACCOUNT_LOCKED", "Account locked for 15 minutes after 5 consecutive failed login attempts", ipAddress);
            } else {
                recordAudit("ANONYMOUS", email, "LOGIN_FAILED", "Invalid password attempt (" + attempts + "/5)", ipAddress);
            }

            userRepository.save(user);
            throw new BadCredentialsException("Invalid email or password");
        }

        // Login success: reset lockout and failure counters
        user.setFailedAttempts(0);
        user.setLockedUntil(null);
        userRepository.save(user);

        UserSummaryDto summary = toUserSummary(user);
        String token = jwtUtils.generateJwtTokenWithClaims(
                user.getEmail(),
                summary.getRoles(),
                summary.getPermissions(),
                user.getName(),
                user.getPermissionVersion()
        );

        recordAudit(email, email, "LOGIN_SUCCESS", "Operator authenticated successfully", ipAddress);
        return new AuthResponse(token, summary);
    }

    @Transactional(readOnly = true)
    public UserSummaryDto getMe(String email) {
        User user = userRepository.findByEmail(email.trim().toLowerCase())
                .orElseThrow(() -> new BadCredentialsException("User not found"));
        return toUserSummary(user);
    }

    @Transactional
    public void changePassword(String email, ChangePasswordRequest req, String ipAddress) {
        if (req.getNewPassword() == null || req.getNewPassword().length() < 12) {
            throw new IllegalArgumentException("New password must be at least 12 characters in length.");
        }

        User user = userRepository.findByEmail(email.trim().toLowerCase())
                .orElseThrow(() -> new BadCredentialsException("User not found"));

        if (!passwordEncoder.matches(req.getCurrentPassword(), user.getPassword())) {
            recordAudit(email, email, "PASSWORD_CHANGE_FAILED", "Incorrect current password supplied", ipAddress);
            throw new BadCredentialsException("Current password does not match.");
        }

        user.setPassword(passwordEncoder.encode(req.getNewPassword()));
        user.setMustChangePassword(false);
        user.setPermissionVersion(user.getPermissionVersion() + 1L); // Force token refresh on password change
        userRepository.save(user);

        recordAudit(email, email, "PASSWORD_CHANGED", "Operator successfully changed account password", ipAddress);
    }

    @Transactional
    public void recordLogout(String email, String ipAddress) {
        recordAudit(email, email, "LOGOUT", "Operator logged out of session", ipAddress);
    }

    public UserSummaryDto toUserSummary(User user) {
        UserSummaryDto dto = new UserSummaryDto();
        dto.setId(user.getId());
        dto.setEmail(user.getEmail());
        dto.setName(user.getName());
        dto.setBadgeNumber(user.getBadgeNumber());
        dto.setDepartment(user.getDepartment());
        dto.setStatus(user.getStatus());
        dto.setMustChangePassword(user.isMustChangePassword());
        dto.setPermissionVersion(user.getPermissionVersion());

        Set<String> roleNames = new HashSet<>();
        if (user.getRoles() != null && !user.getRoles().isEmpty()) {
            roleNames = user.getRoles().stream()
                    .map(RoleEntity::getRoleName)
                    .collect(Collectors.toSet());
        } else if (user.getRole() != null) {
            roleNames.add(user.getRole().toUpperCase());
        }
        dto.setRoles(roleNames);

        Set<String> permissions = new HashSet<>();
        for (PermissionEntity p : user.getEffectivePermissions()) {
            permissions.add(p.getPermissionKey());
        }
        dto.setPermissions(permissions);

        return dto;
    }

    private void recordAudit(String actor, String target, String action, String details, String ip) {
        try {
            auditRepo.save(new IamAuditLogEntity(actor, target, action, details, ip, Instant.now()));
        } catch (Exception e) {
            // Silently suppress audit failure to not block core flow
        }
    }
}
