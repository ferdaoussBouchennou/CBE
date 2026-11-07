package com.spring.backend.controller;

import com.spring.backend.dto.message.CreateMessageRequest;
import com.spring.backend.dto.message.MessageResponse;
import com.spring.backend.entity.Utilisateur;
import com.spring.backend.repository.UtilisateurRepository;
import com.spring.backend.service.JwtService;
import com.spring.backend.service.MessageService;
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
@RequestMapping("/api/messages")
@RequiredArgsConstructor
public class MessageController {

    private final MessageService messageService;
    private final UtilisateurRepository utilisateurRepository;
    private final JwtService jwtService;

    @GetMapping("/projet/{projetId}")
    public ResponseEntity<?> getMessages(
            @PathVariable Long projetId,
            @RequestParam(required = false) Long voletId,
            @AuthenticationPrincipal Utilisateur principalUser,
            @RequestHeader(value = "Authorization", required = false) String authHeader
    ) {
        try {
            Utilisateur currentUser = resolveUser(principalUser, authHeader);
            List<MessageResponse> list = messageService.getMessagesByProjet(projetId, voletId, currentUser);
            return ResponseEntity.ok(list);
        } catch (SecurityException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", e.getMessage()));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", e.getMessage()));
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(Map.of("error", e.getMessage()));
        }
    }

    @GetMapping("/projet/{projetId}/non-lus")
    public ResponseEntity<?> countNonLus(
            @PathVariable Long projetId,
            @AuthenticationPrincipal Utilisateur principalUser,
            @RequestHeader(value = "Authorization", required = false) String authHeader
    ) {
        try {
            Utilisateur currentUser = resolveUser(principalUser, authHeader);
            long nonLus = messageService.countNonLus(projetId, currentUser);
            return ResponseEntity.ok(Map.of("nonLus", nonLus));
        } catch (SecurityException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", e.getMessage()));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", e.getMessage()));
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(Map.of("error", e.getMessage()));
        }
    }

    @PostMapping("/projet/{projetId}")
    public ResponseEntity<?> createMessage(
            @PathVariable Long projetId,
            @Valid @RequestBody CreateMessageRequest request,
            @AuthenticationPrincipal Utilisateur principalUser,
            @RequestHeader(value = "Authorization", required = false) String authHeader
    ) {
        try {
            Utilisateur currentUser = resolveUser(principalUser, authHeader);
            MessageResponse resp = messageService.createMessage(projetId, request, currentUser);
            return ResponseEntity.status(HttpStatus.CREATED).body(resp);
        } catch (SecurityException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", e.getMessage()));
        } catch (IllegalStateException e) {
            return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(Map.of("error", e.getMessage()));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(Map.of("error", e.getMessage()));
        }
    }

    private Utilisateur resolveUser(Utilisateur principalUser, String authHeader) {
        if (principalUser != null) {
            return principalUser;
        }
        Object contextPrincipal = SecurityContextHolder.getContext().getAuthentication() != null
                ? SecurityContextHolder.getContext().getAuthentication().getPrincipal() : null;
        if (contextPrincipal instanceof Utilisateur u) {
            return u;
        }
        if (authHeader != null && authHeader.startsWith("Bearer ")) {
            String token = authHeader.substring(7);
            String email = jwtService.extractEmail(token);
            if (email != null) {
                return utilisateurRepository.findByEmail(email).orElse(null);
            }
        }
        return null;
    }
}
