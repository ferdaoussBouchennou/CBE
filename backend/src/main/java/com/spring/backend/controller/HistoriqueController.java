package com.spring.backend.controller;

import com.spring.backend.dto.audit.AuditResponse;
import com.spring.backend.entity.Utilisateur;
import com.spring.backend.repository.UtilisateurRepository;
import com.spring.backend.service.JournalAuditService;
import com.spring.backend.service.JwtService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/historique")
@RequiredArgsConstructor
public class HistoriqueController {

    private final JournalAuditService journalAuditService;
    private final UtilisateurRepository utilisateurRepository;
    private final JwtService jwtService;

    @GetMapping
    public ResponseEntity<?> getHistoriqueEntreprise(
            @AuthenticationPrincipal Utilisateur principal,
            @RequestHeader(value = "Authorization", required = false) String authHeader) {
        try {
            Utilisateur user = resolveUser(principal, authHeader);
            List<AuditResponse> list = journalAuditService.getHistoriqueEntreprise(user);
            return ResponseEntity.ok(list);
        } catch (SecurityException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", e.getMessage()));
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("error", "Erreur: " + e.getMessage()));
        }
    }

    @GetMapping("/projet/{projetId}")
    public ResponseEntity<?> getHistoriqueByProject(
            @AuthenticationPrincipal Utilisateur principal,
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @PathVariable Long projetId) {
        try {
            Utilisateur user = resolveUser(principal, authHeader);
            List<AuditResponse> list = journalAuditService.getHistoriqueByProject(user, projetId);
            return ResponseEntity.ok(list);
        } catch (SecurityException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", e.getMessage()));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("error", "Erreur: " + e.getMessage()));
        }
    }

    private Utilisateur resolveUser(Utilisateur principal, String authHeader) {
        if (principal != null) return principal;
        if (authHeader != null && authHeader.startsWith("Bearer ")) {
            String token = authHeader.substring(7);
            if (jwtService.validateToken(token)) {
                String email = jwtService.extractEmail(token);
                if (email != null) return utilisateurRepository.findByEmail(email).orElse(null);
            }
        }
        throw new IllegalArgumentException("Authentification requise.");
    }
}
