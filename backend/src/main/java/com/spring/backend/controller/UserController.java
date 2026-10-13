package com.spring.backend.controller;

import com.spring.backend.dto.partner.PartnerStatusRequest;
import com.spring.backend.entity.Utilisateur;
import com.spring.backend.repository.UtilisateurRepository;
import com.spring.backend.service.JwtService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/users")
@RequiredArgsConstructor
public class UserController {

    private final UtilisateurRepository utilisateurRepository;
    private final JwtService jwtService;

    @PatchMapping("/{id}/status")
    public ResponseEntity<?> updateUserStatus(
            @AuthenticationPrincipal Utilisateur principal,
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @PathVariable Integer id,
            @Valid @RequestBody PartnerStatusRequest request) {
        try {
            Utilisateur admin = resolveUser(principal, authHeader);
            if (!"ENTREPRISE".equalsIgnoreCase(admin.getRole()) || !"ADMIN".equalsIgnoreCase(admin.getProfil())) {
                return ResponseEntity.status(HttpStatus.FORBIDDEN)
                        .body(Map.of("error", "Seul l'administrateur de l'entreprise peut modifier le statut d'un compte."));
            }

            Integer entrepriseId = admin.getEntreprise().getId();
            Utilisateur targetUser = utilisateurRepository.findByIdAndEntrepriseId(id, entrepriseId)
                    .orElseThrow(() -> new IllegalArgumentException("Utilisateur introuvable dans votre entreprise."));

            // Empêcher l'admin de se désactiver lui-même
            if (targetUser.getId().equals(admin.getId())) {
                return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                        .body(Map.of("error", "L'administrateur ne peut pas désactiver son propre compte."));
            }

            targetUser.setActif(request.getActif());
            utilisateurRepository.save(targetUser);

            return ResponseEntity.ok(Map.of(
                    "id", targetUser.getId(),
                    "email", targetUser.getEmail(),
                    "actif", targetUser.getActif(),
                    "message", "Statut du compte mis à jour avec succès"
            ));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", e.getMessage()));
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("error", "Erreur lors de la modification du statut : " + e.getMessage()));
        }
    }

    private Utilisateur resolveUser(Utilisateur principal, String authHeader) {
        if (principal != null) {
            return principal;
        }
        if (authHeader != null && authHeader.startsWith("Bearer ")) {
            String token = authHeader.substring(7);
            if (jwtService.validateToken(token)) {
                String email = jwtService.extractEmail(token);
                if (email != null) {
                    return utilisateurRepository.findByEmail(email).orElse(null);
                }
            }
        }
        throw new IllegalArgumentException("Authentification requise.");
    }
}
