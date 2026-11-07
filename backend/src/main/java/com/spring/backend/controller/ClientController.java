package com.spring.backend.controller;

import com.spring.backend.dto.ClientRequestDto;
import com.spring.backend.dto.ClientResponseDto;
import com.spring.backend.entity.Utilisateur;
import com.spring.backend.repository.UtilisateurRepository;
import com.spring.backend.service.ClientService;
import com.spring.backend.service.JwtService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/clients")
@RequiredArgsConstructor
public class ClientController {

    private final ClientService clientService;
    private final UtilisateurRepository utilisateurRepository;
    private final JwtService jwtService;

    /**
     * 1. GET /api/clients
     * Lister tous les clients de l'entreprise courante
     */
    @GetMapping
    public ResponseEntity<?> getAllClients(
            @AuthenticationPrincipal Utilisateur principalUser,
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestParam(required = false, defaultValue = "false") boolean assignable
    ) {
        try {
            Utilisateur currentUser = resolveUser(principalUser, authHeader);
            List<ClientResponseDto> clients = clientService.getAllClients(currentUser, assignable);
            return ResponseEntity.ok(clients);
        } catch (SecurityException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", e.getMessage()));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(Map.of("error", e.getMessage()));
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("error", "Erreur lors de la récupération des clients: " + e.getMessage()));
        }
    }

    /**
     * 2. GET /api/clients/{id}
     * Récupérer un client par son ID
     */
    @GetMapping("/{id}")
    public ResponseEntity<?> getClientById(
            @PathVariable Long id,
            @AuthenticationPrincipal Utilisateur principalUser,
            @RequestHeader(value = "Authorization", required = false) String authHeader
    ) {
        try {
            Utilisateur currentUser = resolveUser(principalUser, authHeader);
            ClientResponseDto client = clientService.getClientById(id, currentUser);
            return ResponseEntity.ok(client);
        } catch (SecurityException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", e.getMessage()));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", e.getMessage()));
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("error", "Erreur lors de la récupération du client: " + e.getMessage()));
        }
    }

    /**
     * 3. POST /api/clients
     * Créer un nouveau compte client
     */
    @PostMapping
    public ResponseEntity<?> createClient(
            @Valid @RequestBody ClientRequestDto request,
            @AuthenticationPrincipal Utilisateur principalUser,
            @RequestHeader(value = "Authorization", required = false) String authHeader
    ) {
        try {
            Utilisateur currentUser = resolveUser(principalUser, authHeader);
            ClientResponseDto created = clientService.createClient(request, currentUser);
            return ResponseEntity.status(HttpStatus.CREATED).body(created);
        } catch (SecurityException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", e.getMessage()));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(Map.of("error", e.getMessage()));
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("error", "Erreur lors de la création du client: " + e.getMessage()));
        }
    }

    /**
     * 4. PUT /api/clients/{id}
     * Mettre à jour un client
     */
    @PutMapping("/{id}")
    public ResponseEntity<?> updateClient(
            @PathVariable Long id,
            @Valid @RequestBody ClientRequestDto request,
            @AuthenticationPrincipal Utilisateur principalUser,
            @RequestHeader(value = "Authorization", required = false) String authHeader
    ) {
        try {
            Utilisateur currentUser = resolveUser(principalUser, authHeader);
            ClientResponseDto updated = clientService.updateClient(id, request, currentUser);
            return ResponseEntity.ok(updated);
        } catch (SecurityException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", e.getMessage()));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(Map.of("error", e.getMessage()));
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("error", "Erreur lors de la mise à jour du client: " + e.getMessage()));
        }
    }

    /**
     * 5. PATCH /api/clients/{id}/toggle-status
     * Basculer le statut d'un client (Actif <-> Inactif - RG-10)
     */
    @PatchMapping("/{id}/toggle-status")
    public ResponseEntity<?> toggleClientStatus(
            @PathVariable Long id,
            @AuthenticationPrincipal Utilisateur principalUser,
            @RequestHeader(value = "Authorization", required = false) String authHeader
    ) {
        try {
            Utilisateur currentUser = resolveUser(principalUser, authHeader);
            ClientResponseDto result = clientService.toggleClientStatus(id, currentUser);
            return ResponseEntity.ok(result);
        } catch (SecurityException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", e.getMessage()));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", e.getMessage()));
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("error", "Erreur lors du changement de statut: " + e.getMessage()));
        }
    }

    /**
     * 6. POST /api/clients/{id}/reset-password
     * Envoie un lien d'invitation ou de réinitialisation (sans transmettre de mot de passe).
     */
    @PostMapping("/{id}/reset-password")
    public ResponseEntity<?> resetClientPassword(
            @PathVariable Long id,
            @AuthenticationPrincipal Utilisateur principalUser,
            @RequestHeader(value = "Authorization", required = false) String authHeader
    ) {
        try {
            Utilisateur currentUser = resolveUser(principalUser, authHeader);
            ClientResponseDto result = clientService.resetClientPassword(id, currentUser);
            return ResponseEntity.ok(result);
        } catch (SecurityException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", e.getMessage()));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", e.getMessage()));
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("error", "Erreur lors de la réinitialisation du mot de passe: " + e.getMessage()));
        }
    }

    @PostMapping("/{id}/resend-invitation")
    public ResponseEntity<?> resendInvitation(@PathVariable Long id, @AuthenticationPrincipal Utilisateur principal,
            @RequestHeader(value = "Authorization", required = false) String authHeader) {
        try { return ResponseEntity.ok(clientService.resendInvitation(id, resolveUser(principal, authHeader))); }
        catch (IllegalArgumentException e) { return ResponseEntity.badRequest().body(Map.of("error", e.getMessage())); }
        catch (IllegalStateException e) { return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", e.getMessage())); }
    }

    @DeleteMapping("/{id}/invitation")
    public ResponseEntity<?> cancelInvitation(@PathVariable Long id, @AuthenticationPrincipal Utilisateur principal,
            @RequestHeader(value = "Authorization", required = false) String authHeader) {
        try { clientService.cancelInvitation(id, resolveUser(principal, authHeader)); return ResponseEntity.ok(Map.of("message", "Invitation annulée.")); }
        catch (IllegalArgumentException e) { return ResponseEntity.badRequest().body(Map.of("error", e.getMessage())); }
        catch (IllegalStateException e) { return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", e.getMessage())); }
    }

    /**
     * Résout l'utilisateur courant soit depuis le SecurityContext, soit depuis le header Authorization.
     */
    private Utilisateur resolveUser(Utilisateur principalUser, String authHeader) {
        if (principalUser != null) {
            return principalUser;
        }

        Object contextPrincipal = SecurityContextHolder.getContext().getAuthentication() != null
                ? SecurityContextHolder.getContext().getAuthentication().getPrincipal()
                : null;
        if (contextPrincipal instanceof Utilisateur) {
            return (Utilisateur) contextPrincipal;
        }

        if (authHeader != null && authHeader.startsWith("Bearer ")) {
            String token = authHeader.substring(7).trim();
            if (jwtService.validateToken(token)) {
                String email = jwtService.extractEmail(token);
                if (email != null) {
                    return utilisateurRepository.findByEmail(email)
                            .orElseThrow(() -> new SecurityException("Utilisateur non trouvé"));
                }
            }
        }

        throw new SecurityException("Utilisateur non authentifié ou token JWT invalide.");
    }
}
