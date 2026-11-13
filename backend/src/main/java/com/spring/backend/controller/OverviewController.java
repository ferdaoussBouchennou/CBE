package com.spring.backend.controller;

import com.spring.backend.entity.Utilisateur;
import com.spring.backend.repository.UtilisateurRepository;
import com.spring.backend.service.JwtService;
import com.spring.backend.service.OverviewService;
import com.spring.backend.service.JournalAuditService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/overview")
@RequiredArgsConstructor
public class OverviewController {

    private final OverviewService overviewService;
    private final UtilisateurRepository utilisateurRepository;
    private final JwtService jwtService;
    private final JournalAuditService journalAuditService;

    @GetMapping
    public ResponseEntity<?> getOverview(
            @AuthenticationPrincipal Utilisateur principal,
            @RequestHeader(value = "Authorization", required = false) String authHeader) {
        try {
            Utilisateur user = resolveUser(principal, authHeader);
            return ResponseEntity.ok(overviewService.getOverview(user));
        } catch (SecurityException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", e.getMessage()));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("error", "Erreur lors du chargement de la vue d'ensemble: " + e.getMessage()));
        }
    }

    @GetMapping("/analytics")
    public ResponseEntity<?> getAnalytics(
            @AuthenticationPrincipal Utilisateur principal,
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestParam(required = false) String from,
            @RequestParam(required = false) String to,
            @RequestParam(required = false) java.util.List<Long> clientIds,
            @RequestParam(required = false) java.util.List<Long> partnerIds,
            @RequestParam(required = false) java.util.List<Long> managerIds,
            @RequestParam(required = false) java.util.List<String> projectStatuses,
            @RequestParam(required = false) String voletType) {
        try {
            Utilisateur user = resolveUser(principal, authHeader);
            return ResponseEntity.ok(overviewService.getAnalytics(user, from, to, clientIds, partnerIds, managerIds,
                    projectStatuses, voletType));
        } catch (SecurityException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", e.getMessage()));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        } catch (java.time.format.DateTimeParseException e) {
            return ResponseEntity.badRequest().body(Map.of("error", "Format de date invalide. Utilisez AAAA-MM-JJ."));
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("error", "Impossible de calculer les indicateurs pour le moment."));
        }
    }

    @PostMapping("/export-audit")
    public ResponseEntity<?> auditExport(
            @AuthenticationPrincipal Utilisateur principal,
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestBody Map<String, Object> payload) {
        try {
            Utilisateur user = resolveUser(principal, authHeader);
            if (user.getEntreprise() == null || !("ADMIN".equalsIgnoreCase(user.getProfil()) || "MANAGER".equalsIgnoreCase(user.getProfil())))
                throw new SecurityException("Accès réservé à l’équipe entreprise.");
            String format = String.valueOf(payload.getOrDefault("format", "PDF"));
            String filters = String.valueOf(payload.getOrDefault("filters", ""));
            journalAuditService.logUserAction(user, null, null, "EXPORT", "VUE_ENSEMBLE", null,
                    "Export " + format + " du tableau de bord. Filtres: " + filters);
            return ResponseEntity.ok(Map.of("message", "Export tracé."));
        } catch (SecurityException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", e.getMessage()));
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
