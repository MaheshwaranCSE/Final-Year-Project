package com.blockvault.service.security;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.HexFormat;

/**
 * Generates and validates short-lived HMAC-SHA256 tokens for AI incident
 * snapshots, H.264 video clips, and the SSE alert stream.
 * Mirrors StreamTokenService so browser <img>, <video>, and EventSource
 * elements never need raw JWTs or permanent credentials in URLs.
 */
@Service
public class AiMediaTokenService {

    @Value("${app.camera.stream-token-secret:bv_stream_sec_99382f8a10cbe774102947192837419028347102}")
    private String tokenSecret;

    private static final long DEFAULT_TTL_SECONDS = 120; // 2 minutes
    private static final long SSE_TTL_SECONDS = 300;     // 5 minutes

    public String generateMediaToken(String eventId, String username) {
        return generateScopedToken("media", eventId, username, DEFAULT_TTL_SECONDS);
    }

    public boolean validateMediaToken(String token, String expectedEventId) {
        return validateScopedToken(token, "media", expectedEventId);
    }

    public String generateSseToken(String username) {
        return generateScopedToken("sse", "all", username, SSE_TTL_SECONDS);
    }

    public boolean validateSseToken(String token) {
        return validateScopedToken(token, "sse", "all");
    }

    private String generateScopedToken(String scope, String resourceId, String username, long ttlSeconds) {
        long expiresAt = Instant.now().plusSeconds(ttlSeconds).toEpochMilli();
        String safeUser = username != null ? username.replace(":", "_") : "unknown";
        String safeResource = resourceId != null ? resourceId.replace(":", "_") : "none";
        String payload = scope + ":" + safeResource + ":" + safeUser + ":" + expiresAt;
        return payload + ":" + computeHmac(payload);
    }

    private boolean validateScopedToken(String token, String expectedScope, String expectedResourceId) {
        if (token == null || token.isBlank()) {
            return false;
        }
        String[] parts = token.split(":");
        if (parts.length != 5) {
            return false;
        }
        String scope = parts[0];
        String resourceId = parts[1];
        String user = parts[2];
        long expiresAt;
        try {
            expiresAt = Long.parseLong(parts[3]);
        } catch (NumberFormatException e) {
            return false;
        }
        String providedSig = parts[4];

        if (!expectedScope.equals(scope) || !expectedResourceId.equals(resourceId)) {
            return false;
        }
        if (System.currentTimeMillis() > expiresAt) {
            return false;
        }
        String payload = scope + ":" + resourceId + ":" + user + ":" + expiresAt;
        String expectedSig = computeHmac(payload);
        return MessageDigest.isEqual(
                providedSig.getBytes(StandardCharsets.UTF_8),
                expectedSig.getBytes(StandardCharsets.UTF_8)
        );
    }

    private String computeHmac(String data) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(tokenSecret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            return HexFormat.of().formatHex(mac.doFinal(data.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) {
            throw new RuntimeException("HMAC computation failed", e);
        }
    }
}
