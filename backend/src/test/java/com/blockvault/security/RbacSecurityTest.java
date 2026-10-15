package com.blockvault.security;

import com.blockvault.dto.IamDtos.LoginRequest;
import com.blockvault.entity.User;
import com.blockvault.repository.UserRepository;
import com.blockvault.service.security.AuthService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.LockedException;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.web.servlet.MockMvc;

import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
class RbacSecurityTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private AuthService authService;

    @Autowired
    private UserRepository userRepository;

    @Test
    void unauthenticatedCameraAccess_isRejected() throws Exception {
        mockMvc.perform(get("/api/cameras"))
                .andExpect(status().isForbidden());
    }

    @Test
    @WithMockUser(username = "auditor@blockvault.local", authorities = {"ROLE_AUDITOR", "camera:view"})
    void auditorWithCameraView_canViewCameras() throws Exception {
        mockMvc.perform(get("/api/cameras"))
                .andExpect(status().isOk());
    }

    @Test
    @WithMockUser(username = "limited@blockvault.local", authorities = {"ROLE_USER", "dossier:export"})
    void userWithoutCameraView_isForbiddenFromCameras() throws Exception {
        mockMvc.perform(get("/api/cameras"))
                .andExpect(status().isForbidden());
    }

    @Test
    @WithMockUser(username = "auditor@blockvault.local", authorities = {"ROLE_AUDITOR", "camera:view"})
    void auditorWithoutConfigure_isForbiddenFromRegisteringCamera() throws Exception {
        mockMvc.perform(post("/api/cameras")
                .contentType("application/json")
                .content("{\"streamUrl\":\"http://192.168.1.100:8080/video\"}"))
                .andExpect(status().isForbidden());
    }

    @Test
    @WithMockUser(username = "investigator@blockvault.local", authorities = {"ROLE_INVESTIGATOR", "camera:record"})
    void investigatorWithoutIamWrite_isForbiddenFromIamManagement() throws Exception {
        mockMvc.perform(post("/api/iam/users")
                .contentType("application/json")
                .content("{\"email\":\"hacker@evil.com\"}"))
                .andExpect(status().isForbidden());
    }

    @Test
    @WithMockUser(username = "admin@blockvault.local", authorities = {"ROLE_SUPER_ADMIN", "iam:users:read", "iam:users:write"})
    void superAdminWithIamRead_canReadUsers() throws Exception {
        mockMvc.perform(get("/api/iam/users"))
                .andExpect(status().isOk());
    }

    @Test
    void timingAttackSafeLogin_unknownUserThrowsBadCredentials() {
        LoginRequest req = new LoginRequest();
        req.setEmail("nonexistent.user." + System.currentTimeMillis() + "@blockvault.local");
        req.setPassword("SomeArbitraryPassword123!");

        assertThrows(BadCredentialsException.class, () -> {
            authService.login(req, "127.0.0.1");
        });
    }

    @Test
    void bruteForceDefense_locksAccountAfter5FailedAttempts() {
        String testEmail = "lockout.test." + System.currentTimeMillis() + "@blockvault.local";

        User u = new User();
        u.setEmail(testEmail);
        u.setName("Lockout Target");
        u.setPassword("$2a$12$K.lA6yP3m5jE8gM7n1qXbeH1OaB2vC3dE4fG5hI6jK7lM8nO9pQrS"); // BCrypt dummy
        u.setRole("INVESTIGATOR");
        u.setStatus("ACTIVE");
        userRepository.save(u);

        LoginRequest req = new LoginRequest();
        req.setEmail(testEmail);
        req.setPassword("WrongPassword1!");

        // 4 failed attempts should throw BadCredentialsException
        for (int i = 0; i < 4; i++) {
            assertThrows(BadCredentialsException.class, () -> authService.login(req, "127.0.0.1"));
        }

        // 5th failed attempt triggers account lock
        assertThrows(BadCredentialsException.class, () -> authService.login(req, "127.0.0.1"));

        // 6th attempt is blocked by LockedException
        assertThrows(LockedException.class, () -> authService.login(req, "127.0.0.1"));
    }
}
