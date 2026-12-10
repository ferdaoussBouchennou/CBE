package com.spring.backend.controller;

import com.spring.backend.service.E2eRegistrationCleanupService;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;

@RestController
@Profile("e2e")
@RequestMapping("/api/e2e-support/registration")
@RequiredArgsConstructor
public class E2eRegistrationCleanupController {

    private final E2eRegistrationCleanupService cleanupService;

    @Value("${cbe.e2e.cleanup-token}")
    private String cleanupToken;

    @DeleteMapping
    public ResponseEntity<Void> deleteRegistration(
            @RequestHeader(value = "X-E2E-Cleanup-Token", required = false) String providedToken,
            @RequestParam String email) {
        if (!hasValidToken(providedToken)) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }

        try {
            cleanupService.deleteRegistration(email);
            return ResponseEntity.noContent().build();
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().build();
        } catch (IllegalStateException | DataIntegrityViolationException e) {
            return ResponseEntity.status(HttpStatus.CONFLICT).build();
        }
    }

    private boolean hasValidToken(String providedToken) {
        if (providedToken == null || cleanupToken == null || cleanupToken.isBlank()) {
            return false;
        }
        return MessageDigest.isEqual(
                cleanupToken.getBytes(StandardCharsets.UTF_8),
                providedToken.getBytes(StandardCharsets.UTF_8));
    }
}
