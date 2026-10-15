package com.blockvault;

import com.blockvault.entity.RoleEntity;
import com.blockvault.entity.User;
import com.blockvault.repository.PermissionRepository;
import com.blockvault.repository.RoleRepository;
import com.blockvault.repository.UserRepository;
import com.blockvault.security.JwtUtils;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import java.util.List;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest
class BlockVaultApplicationTests {

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private RoleRepository roleRepository;

    @Autowired
    private PermissionRepository permissionRepository;

    @Autowired
    private JwtUtils jwtUtils;

    @Test
    void contextLoads() {
        assertNotNull(userRepository);
        assertNotNull(roleRepository);
        assertNotNull(permissionRepository);
        assertNotNull(jwtUtils);
    }

    @Test
    void testBootstrapSuperAdminAndSystemRoles() {
        // Verify 20 granular permissions exist
        assertTrue(permissionRepository.count() >= 20, "Should have registered at least 20 permissions");

        // Verify 5 system roles exist
        List<String> expectedRoles = List.of("SUPER_ADMIN", "ADMIN", "INVESTIGATOR", "AUDITOR", "COURT_OFFICER");
        for (String roleName : expectedRoles) {
            Optional<RoleEntity> roleOpt = roleRepository.findByRoleName(roleName);
            assertTrue(roleOpt.isPresent(), "System role " + roleName + " should exist");
            assertTrue(roleOpt.get().isSystemRole(), "Role " + roleName + " should be marked as system role");
            assertFalse(roleOpt.get().getPermissions().isEmpty(), "Role " + roleName + " should have assigned permissions");
        }

        // Verify bootstrap Super Admin exists
        Optional<User> superAdminOpt = userRepository.findByEmail("admin@blockvault.local");
        assertTrue(superAdminOpt.isPresent(), "Bootstrap Super Admin should exist");
        User superAdmin = superAdminOpt.get();
        assertEquals("ACTIVE", superAdmin.getStatus());
        assertTrue(superAdmin.isMustChangePassword(), "Bootstrap Super Admin must be flagged to change password on first login");
        assertTrue(superAdmin.getEffectivePermissions().size() >= 20, "Super Admin must possess all granular permissions");
    }

    @Test
    void testJwtGenerationAndValidation() {
        Set<String> roles = Set.of("SUPER_ADMIN");
        Set<String> perms = Set.of("evidence:read", "evidence:upload", "camera:view");
        String token = jwtUtils.generateJwtTokenWithClaims("test.admin@blockvault.local", roles, perms, "Test Admin", 2L);

        assertNotNull(token);
        assertTrue(jwtUtils.validateJwtToken(token));
        assertEquals("test.admin@blockvault.local", jwtUtils.getUserNameFromJwtToken(token));
        assertEquals(2L, jwtUtils.getPermissionVersionFromJwtToken(token));

        List<String> extractedRoles = jwtUtils.getRolesFromJwtToken(token);
        assertTrue(extractedRoles.contains("SUPER_ADMIN"));

        List<String> extractedPerms = jwtUtils.getPermissionsFromJwtToken(token);
        assertTrue(extractedPerms.contains("evidence:read"));
        assertTrue(extractedPerms.contains("evidence:upload"));
        assertTrue(extractedPerms.contains("camera:view"));
    }
}