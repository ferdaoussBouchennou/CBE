package com.spring.backend.controller;

import com.spring.backend.dto.reunion.CreateReunionRequest;
import com.spring.backend.dto.reunion.ReunionResponse;
import com.spring.backend.dto.reunion.UpdateReunionRequest;
import com.spring.backend.dto.document.DocumentResponse;
import com.spring.backend.entity.Utilisateur;
import com.spring.backend.repository.UtilisateurRepository;
import com.spring.backend.service.JwtService;
import com.spring.backend.service.ReunionService;
import com.spring.backend.service.DocumentService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/reunions")
@RequiredArgsConstructor
public class ReunionController {

    private final ReunionService reunionService;
    private final DocumentService documentService;
    private final UtilisateurRepository utilisateurRepository;
    private final JwtService jwtService;

    @GetMapping("/{id}/pieces-jointes")
    public ResponseEntity<?> listMeetingMinutes(
            @AuthenticationPrincipal Utilisateur principal,
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @PathVariable Long id) {
        try {
            Utilisateur user = resolveUser(principal, authHeader);
            List<DocumentResponse> files = documentService.listMeetingMinutes(user, id);
            return ResponseEntity.ok(files);
        } catch (SecurityException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", e.getMessage()));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", e.getMessage()));
        }
    }

    @PostMapping(value = "/{id}/pieces-jointes", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<?> uploadMeetingMinutes(
            @AuthenticationPrincipal Utilisateur principal,
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @PathVariable Long id,
            @RequestParam("file") MultipartFile file) {
        try {
            Utilisateur user = resolveUser(principal, authHeader);
            DocumentResponse response = documentService.uploadMeetingMinutes(user, id, file);
            return ResponseEntity.status(HttpStatus.CREATED).body(response);
        } catch (SecurityException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", e.getMessage()));
        } catch (IllegalStateException e) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("error", e.getMessage()));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("error", "Impossible d’ajouter le PV pour le moment."));
        }
    }

    @PostMapping
    public ResponseEntity<?> create(
            @AuthenticationPrincipal Utilisateur principal,
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestBody CreateReunionRequest request) {
        try {
            Utilisateur user = resolveUser(principal, authHeader);
            ReunionResponse response = reunionService.createReunion(user, request);
            return ResponseEntity.status(HttpStatus.CREATED).body(response);
        } catch (SecurityException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", e.getMessage()));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("error", "Erreur: " + e.getMessage()));
        }
    }

    @GetMapping
    public ResponseEntity<?> getAllByEntreprise(
            @AuthenticationPrincipal Utilisateur principal,
            @RequestHeader(value = "Authorization", required = false) String authHeader) {
        try {
            Utilisateur user = resolveUser(principal, authHeader);
            List<ReunionResponse> list = reunionService.getReunionsEntreprise(user);
            return ResponseEntity.ok(list);
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("error", "Erreur: " + e.getMessage()));
        }
    }

    @GetMapping("/projet/{projetId}")
    public ResponseEntity<?> getByProjet(
            @AuthenticationPrincipal Utilisateur principal,
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @PathVariable Long projetId) {
        try {
            Utilisateur user = resolveUser(principal, authHeader);
            List<ReunionResponse> list = reunionService.getReunionsByProject(user, projetId);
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

    @GetMapping("/{id}")
    public ResponseEntity<?> getById(
            @AuthenticationPrincipal Utilisateur principal,
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @PathVariable Long id) {
        try {
            Utilisateur user = resolveUser(principal, authHeader);
            ReunionResponse response = reunionService.getReunionById(user, id);
            return ResponseEntity.ok(response);
        } catch (SecurityException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", e.getMessage()));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", e.getMessage()));
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("error", "Erreur: " + e.getMessage()));
        }
    }

    @PutMapping("/{id}")
    public ResponseEntity<?> update(
            @AuthenticationPrincipal Utilisateur principal,
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @PathVariable Long id,
            @RequestBody UpdateReunionRequest request) {
        try {
            Utilisateur user = resolveUser(principal, authHeader);
            ReunionResponse response = reunionService.updateReunion(user, id, request);
            return ResponseEntity.ok(response);
        } catch (SecurityException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", e.getMessage()));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("error", "Erreur: " + e.getMessage()));
        }
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<?> delete(
            @AuthenticationPrincipal Utilisateur principal,
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @PathVariable Long id,
            @RequestBody(required = false) Map<String, String> body,
            @RequestParam(value = "motif", required = false) String motifParam) {
        try {
            Utilisateur user = resolveUser(principal, authHeader);
            String motif = body != null && body.containsKey("motif") ? body.get("motif") : motifParam;
            if (motif == null) reunionService.deleteReunion(user, id);
            else reunionService.deleteReunion(user, id, motif);
            return ResponseEntity.ok(Map.of("message", "Réunion annulée avec succès."));
        } catch (SecurityException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", e.getMessage()));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        } catch (IllegalStateException e) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("error", e.getMessage()));
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("error", "Erreur: " + e.getMessage()));
        }
    }

    @PatchMapping("/{id}/annuler")
    public ResponseEntity<?> annuler(
            @AuthenticationPrincipal Utilisateur principal,
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @PathVariable Long id,
            @RequestBody(required = false) Map<String, String> body) {
        try {
            Utilisateur user = resolveUser(principal, authHeader);
            String motif = body != null ? body.get("motif") : null;
            if (motif == null) reunionService.deleteReunion(user, id);
            else reunionService.deleteReunion(user, id, motif);
            return ResponseEntity.ok(Map.of("message", "Réunion annulée avec succès."));
        } catch (SecurityException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", e.getMessage()));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        } catch (IllegalStateException e) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("error", e.getMessage()));
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("error", "Erreur: " + e.getMessage()));
        }
    }

    @PatchMapping("/{id}/repondre")
    public ResponseEntity<?> repondre(
            @AuthenticationPrincipal Utilisateur principal,
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @PathVariable Long id,
            @RequestBody Map<String, String> body) {
        try {
            Utilisateur user = resolveUser(principal, authHeader);
            String reponse = body.get("reponse"); // ACCEPTE or REFUSE
            String motif = body.get("motif");
            ReunionResponse response = reunionService.repondreInvitation(user, id, reponse, motif);
            return ResponseEntity.ok(response);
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
