package com.blockvault.dto;

import java.time.Instant;
import java.util.List;
import java.util.Set;

public class IamDtos {

    public static class LoginRequest {
        private String email;
        private String password;

        public String getEmail() { return email; }
        public void setEmail(String email) { this.email = email; }
        public String getPassword() { return password; }
        public void setPassword(String password) { this.password = password; }
    }

    public static class AuthResponse {
        private String token;
        private UserSummaryDto user;

        public AuthResponse() {}
        public AuthResponse(String token, UserSummaryDto user) {
            this.token = token;
            this.user = user;
        }

        public String getToken() { return token; }
        public void setToken(String token) { this.token = token; }
        public UserSummaryDto getUser() { return user; }
        public void setUser(UserSummaryDto user) { this.user = user; }
    }

    public static class UserSummaryDto {
        private Long id;
        private String email;
        private String name;
        private String badgeNumber;
        private String department;
        private String status;
        private boolean mustChangePassword;
        private Set<String> roles;
        private Set<String> permissions;
        private long permissionVersion;

        public Long getId() { return id; }
        public void setId(Long id) { this.id = id; }
        public String getEmail() { return email; }
        public void setEmail(String email) { this.email = email; }
        public String getName() { return name; }
        public void setName(String name) { this.name = name; }
        public String getBadgeNumber() { return badgeNumber; }
        public void setBadgeNumber(String badgeNumber) { this.badgeNumber = badgeNumber; }
        public String getDepartment() { return department; }
        public void setDepartment(String department) { this.department = department; }
        public String getStatus() { return status; }
        public void setStatus(String status) { this.status = status; }
        public boolean isMustChangePassword() { return mustChangePassword; }
        public void setMustChangePassword(boolean mustChangePassword) { this.mustChangePassword = mustChangePassword; }
        public Set<String> getRoles() { return roles; }
        public void setRoles(Set<String> roles) { this.roles = roles; }
        public String getRole() {
            if (roles != null && !roles.isEmpty()) {
                return roles.iterator().next();
            }
            return "SUPER_ADMIN";
        }
        public Set<String> getPermissions() { return permissions; }
        public void setPermissions(Set<String> permissions) { this.permissions = permissions; }
        public long getPermissionVersion() { return permissionVersion; }
        public void setPermissionVersion(long permissionVersion) { this.permissionVersion = permissionVersion; }
    }

    public static class ChangePasswordRequest {
        private String currentPassword;
        private String newPassword;

        public String getCurrentPassword() { return currentPassword; }
        public void setCurrentPassword(String currentPassword) { this.currentPassword = currentPassword; }
        public String getNewPassword() { return newPassword; }
        public void setNewPassword(String newPassword) { this.newPassword = newPassword; }
    }

    public static class CreateUserRequest {
        private String email;
        private String name;
        private String badgeNumber;
        private String department;
        private Set<String> roles;
        private String initialPassword;

        public String getEmail() { return email; }
        public void setEmail(String email) { this.email = email; }
        public String getName() { return name; }
        public void setName(String name) { this.name = name; }
        public String getBadgeNumber() { return badgeNumber; }
        public void setBadgeNumber(String badgeNumber) { this.badgeNumber = badgeNumber; }
        public String getDepartment() { return department; }
        public void setDepartment(String department) { this.department = department; }
        public Set<String> getRoles() { return roles; }
        public void setRoles(Set<String> roles) { this.roles = roles; }
        public String getInitialPassword() { return initialPassword; }
        public void setInitialPassword(String initialPassword) { this.initialPassword = initialPassword; }
    }

    public static class UpdateUserRequest {
        private String name;
        private String badgeNumber;
        private String department;
        private Set<String> roles;
        private String status;

        public String getName() { return name; }
        public void setName(String name) { this.name = name; }
        public String getBadgeNumber() { return badgeNumber; }
        public void setBadgeNumber(String badgeNumber) { this.badgeNumber = badgeNumber; }
        public String getDepartment() { return department; }
        public void setDepartment(String department) { this.department = department; }
        public Set<String> getRoles() { return roles; }
        public void setRoles(Set<String> roles) { this.roles = roles; }
        public String getStatus() { return status; }
        public void setStatus(String status) { this.status = status; }
    }

    public static class RoleDto {
        private Long id;
        private String roleName;
        private String description;
        private boolean systemRole;
        private Set<String> permissions;
        private long userCount;

        public Long getId() { return id; }
        public void setId(Long id) { this.id = id; }
        public String getRoleName() { return roleName; }
        public void setRoleName(String roleName) { this.roleName = roleName; }
        public String getDescription() { return description; }
        public void setDescription(String description) { this.description = description; }
        public boolean isSystemRole() { return systemRole; }
        public void setSystemRole(boolean systemRole) { this.systemRole = systemRole; }
        public Set<String> getPermissions() { return permissions; }
        public void setPermissions(Set<String> permissions) { this.permissions = permissions; }
        public long getUserCount() { return userCount; }
        public void setUserCount(long userCount) { this.userCount = userCount; }
    }

    public static class CreateRoleRequest {
        private String roleName;
        private String description;
        private Set<String> permissions;

        public String getRoleName() { return roleName; }
        public void setRoleName(String roleName) { this.roleName = roleName; }
        public String getDescription() { return description; }
        public void setDescription(String description) { this.description = description; }
        public Set<String> getPermissions() { return permissions; }
        public void setPermissions(Set<String> permissions) { this.permissions = permissions; }
    }

    public static class UpdateRoleRequest {
        private String description;
        private Set<String> permissions;

        public String getDescription() { return description; }
        public void setDescription(String description) { this.description = description; }
        public Set<String> getPermissions() { return permissions; }
        public void setPermissions(Set<String> permissions) { this.permissions = permissions; }
    }

    public static class PermissionDto {
        private Long id;
        private String permissionKey;
        private String name;
        private String description;
        private String module;

        public PermissionDto() {}
        public PermissionDto(Long id, String permissionKey, String name, String description, String module) {
            this.id = id;
            this.permissionKey = permissionKey;
            this.name = name;
            this.description = description;
            this.module = module;
        }

        public Long getId() { return id; }
        public void setId(Long id) { this.id = id; }
        public String getPermissionKey() { return permissionKey; }
        public void setPermissionKey(String permissionKey) { this.permissionKey = permissionKey; }
        public String getName() { return name; }
        public void setName(String name) { this.name = name; }
        public String getDescription() { return description; }
        public void setDescription(String description) { this.description = description; }
        public String getModule() { return module; }
        public void setModule(String module) { this.module = module; }
    }

    public static class IamAuditLogDto {
        private Long id;
        private String actorEmail;
        private String targetEmail;
        private String action;
        private String details;
        private String ipAddress;
        private Instant timestamp;

        public Long getId() { return id; }
        public void setId(Long id) { this.id = id; }
        public String getActorEmail() { return actorEmail; }
        public void setActorEmail(String actorEmail) { this.actorEmail = actorEmail; }
        public String getTargetEmail() { return targetEmail; }
        public void setTargetEmail(String targetEmail) { this.targetEmail = targetEmail; }
        public String getAction() { return action; }
        public void setAction(String action) { this.action = action; }
        public String getDetails() { return details; }
        public void setDetails(String details) { this.details = details; }
        public String getIpAddress() { return ipAddress; }
        public void setIpAddress(String ipAddress) { this.ipAddress = ipAddress; }
        public Instant getTimestamp() { return timestamp; }
        public void setTimestamp(Instant timestamp) { this.timestamp = timestamp; }
    }
}
