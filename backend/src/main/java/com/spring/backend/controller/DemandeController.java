package com.spring.backend.controller;

import com.spring.backend.dto.demande.ConvertirTacheRequest;
import com.spring.backend.dto.demande.CreateDemandeRequest;
import com.spring.backend.dto.demande.DemandeConversionRequest;
import com.spring.backend.dto.demande.DemandeResponse;
import com.spring.backend.dto.demande.PlanifierReunionDemandeRequest;
import com.spring.backend.dto.demande.UpdateDemandeStatusRequest;
import com.spring.backend.entity.Utilisateur;
import com.spring.backend.repository.UtilisateurRepository;
import com.spring.backend.service.DemandeService;
import com.spring.backend.service.DemandeNotFoundException;
import com.spring.backend.service.JwtService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/demandes")
@RequiredArgsConstructor
@Slf4j
public class DemandeController {

    private final DemandeService demandeService;
    private final UtilisateurRepository utilisateurRepository;
    private final JwtService jwtService;

    @PostMapping
    public ResponseEntity<?> create(
            @AuthenticationPrincipal Utilisateur principal,
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @Valid @RequestBody CreateDemandeRequest request) {
        try {
            Utilisateur user = resolveUser(principal, authHeader);
            DemandeResponse created = demandeService.create(user, request);
            return ResponseEntity.status(HttpStatus.CREATED).body(created);
        } catch (SecurityException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", e.getMessage()));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        } catch (Exception e) {
            log.error("Erreur create demande: ", e);
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("error", "Erreur lors de l'enregistrement de la demande."));
        }
    }

    @GetMapping
    public ResponseEntity<?> list(
            @AuthenticationPrincipal Utilisateur principal,
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestParam(value = "projectId", required = false) Long projectId) {
        try {
            Utilisateur user = resolveUser(principal, authHeader);
            List<DemandeResponse> list = demandeService.list(user, projectId);
            return ResponseEntity.ok(list);
        } catch (DemandeNotFoundException e) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", e.getMessage()));
        } catch (SecurityException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", e.getMessage()));
        } catch (Exception e) {
            log.error("Erreur list demandes: ", e);
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("error", "Erreur lors de la récupération des demandes."));
        }
    }

    @PatchMapping("/{id}/statut")
    public ResponseEntity<?> updateStatut(
            @AuthenticationPrincipal Utilisateur principal,
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @PathVariable Long id,
            @Valid @RequestBody UpdateDemandeStatusRequest request) {
        try {
            Utilisateur user = resolveUser(principal, authHeader);
            DemandeResponse updated = demandeService.updateStatut(user, id, request);
            return ResponseEntity.ok(updated);
        } catch (DemandeNotFoundException e) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", e.getMessage()));
        } catch (SecurityException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", e.getMessage()));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        } catch (Exception e) {
            log.error("Erreur update statut demande: ", e);
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("error", "Erreur lors de la mise à jour de la demande."));
        }
    }

    @PostMapping("/{id}/reunion")
    public ResponseEntity<?> planifierReunion(
            @AuthenticationPrincipal Utilisateur principal,
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @PathVariable Long id,
            @Valid @RequestBody PlanifierReunionDemandeRequest request) {
        try {
            Utilisateur user = resolveUser(principal, authHeader);
            DemandeResponse updated = demandeService.planifierReunion(user, id, request);
            return ResponseEntity.ok(updated);
        } catch (DemandeNotFoundException e) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", e.getMessage()));
        } catch (SecurityException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", e.getMessage()));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        } catch (Exception e) {
            log.error("Erreur planification reunion demande: ", e);
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("error", "Erreur lors de la planification de la réunion."));
        }
    }

    @PostMapping("/{id}/convertir")
    public ResponseEntity<?> convertir(
            @AuthenticationPrincipal Utilisateur principal,
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @PathVariable Long id,
            @RequestBody(required = false) DemandeConversionRequest request) {
        try {
            Utilisateur user = resolveUser(principal, authHeader);
            DemandeResponse converted = demandeService.convertir(user, id, request);
            return ResponseEntity.ok(converted);
        } catch (DemandeNotFoundException e) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", e.getMessage()));
        } catch (SecurityException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", e.getMessage()));
        } catch (IllegalStateException e) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("error", e.getMessage()));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        } catch (Exception e) {
            log.error("Erreur conversion demande: ", e);
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("error", "Erreur lors de la conversion de la demande en projet."));
        }
    }

    @PostMapping("/{id}/convertir-tache")
    public ResponseEntity<?> convertirTache(
            @AuthenticationPrincipal Utilisateur principal,
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @PathVariable Long id,
            @RequestBody(required = false) ConvertirTacheRequest request) {
        try {
            Utilisateur user = resolveUser(principal, authHeader);
            DemandeResponse converted = demandeService.convertirTache(user, id, request);
            return ResponseEntity.ok(converted);
        } catch (DemandeNotFoundException e) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", e.getMessage()));
        } catch (SecurityException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", e.getMessage()));
        } catch (IllegalStateException e) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("error", e.getMessage()));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        } catch (Exception e) {
            log.error("Erreur conversion demande en tache: ", e);
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("error", "Erreur lors de la conversion de la demande en tâche."));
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
