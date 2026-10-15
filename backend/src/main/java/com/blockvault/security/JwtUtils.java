package com.blockvault.security;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.stereotype.Component;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.util.Date;
import java.util.function.Function;

@Component
public class JwtUtils {

    @Value("${app.jwt.secret}")
    private String jwtSecret;

    @Value("${app.jwt.expiration}")
    private int jwtExpirationMs;

    private SecretKey getSigningKey() {
        byte[] keyBytes = jwtSecret.getBytes(StandardCharsets.UTF_8);
        return Keys.hmacShaKeyFor(keyBytes);
    }

    public String generateJwtTokenWithClaims(String email, java.util.Set<String> roles, java.util.Set<String> permissions, String name, Long permissionVersion) {
        String primaryRole = (roles != null && !roles.isEmpty()) ? roles.iterator().next() : "SUPER_ADMIN";
        return Jwts.builder()
                .subject(email)
                .claim("role", primaryRole)
                .claim("roles", roles != null ? new java.util.ArrayList<>(roles) : java.util.Collections.emptyList())
                .claim("permissions", permissions != null ? new java.util.ArrayList<>(permissions) : java.util.Collections.emptyList())
                .claim("name", name)
                .claim("pv", permissionVersion != null ? permissionVersion : 1L)
                .issuedAt(new Date())
                .expiration(new Date((new Date()).getTime() + jwtExpirationMs))
                .signWith(getSigningKey())
                .compact();
    }

    public String generateJwtToken(String email, String role, String name) {
        return Jwts.builder()
                .subject(email)
                .claim("role", role)
                .claim("roles", java.util.List.of(role))
                .claim("permissions", java.util.Collections.emptyList())
                .claim("name", name)
                .claim("pv", 1L)
                .issuedAt(new Date())
                .expiration(new Date((new Date()).getTime() + jwtExpirationMs))
                .signWith(getSigningKey())
                .compact();
    }

    public String getUserNameFromJwtToken(String token) {
        return extractClaim(token, Claims::getSubject);
    }

    public Long getPermissionVersionFromJwtToken(String token) {
        Claims claims = extractAllClaims(token);
        Object pv = claims.get("pv");
        if (pv instanceof Number) {
            return ((Number) pv).longValue();
        }
        return null;
    }

    @SuppressWarnings("unchecked")
    public java.util.List<String> getRolesFromJwtToken(String token) {
        Claims claims = extractAllClaims(token);
        Object roles = claims.get("roles");
        if (roles instanceof java.util.List) {
            return (java.util.List<String>) roles;
        }
        String singleRole = (String) claims.get("role");
        if (singleRole != null) {
            return java.util.List.of(singleRole);
        }
        return java.util.Collections.emptyList();
    }

    @SuppressWarnings("unchecked")
    public java.util.List<String> getPermissionsFromJwtToken(String token) {
        Claims claims = extractAllClaims(token);
        Object perms = claims.get("permissions");
        if (perms instanceof java.util.List) {
            return (java.util.List<String>) perms;
        }
        return java.util.Collections.emptyList();
    }

    public boolean validateJwtToken(String authToken) {
        try {
            Jwts.parser().verifyWith(getSigningKey()).build().parseSignedClaims(authToken);
            return true;
        } catch (Exception e) {
            System.out.println("Invalid JWT signature: " + e.getMessage());
        }
        return false;
    }

    public <T> T extractClaim(String token, Function<Claims, T> claimsResolver) {
        final Claims claims = extractAllClaims(token);
        return claimsResolver.apply(claims);
    }

    private Claims extractAllClaims(String token) {
        return Jwts.parser()
                .verifyWith(getSigningKey())
                .build()
                .parseSignedClaims(token)
                .getPayload();
    }
}
