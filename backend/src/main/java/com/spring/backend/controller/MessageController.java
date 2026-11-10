package com.spring.backend.controller;

import com.spring.backend.dto.message.ConversationResponse;
import com.spring.backend.dto.message.CreateMessageRequest;
import com.spring.backend.dto.message.MessageResponse;
import com.spring.backend.dto.message.DeleteMessageRequest;
import com.spring.backend.dto.message.UpdateMessageRequest;
import com.spring.backend.entity.Utilisateur;
import com.spring.backend.repository.UtilisateurRepository;
import com.spring.backend.service.JwtService;
import com.spring.backend.service.MessageService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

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
            @AuthenticationPrincipal Utilisateur principalUser,
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestParam(value = "apresId", required = false) Long apresId,
            @RequestParam(value = "marquerLu", defaultValue = "true") boolean marquerLu
    ) {
        try {
            Utilisateur currentUser = resolveUser(principalUser, authHeader);
            List<MessageResponse> list = apresId == null && marquerLu
                    ? messageService.getMessagesByProjet(projetId, currentUser)
                    : messageService.getMessagesByProjet(projetId, currentUser, apresId, marquerLu);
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
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", e.getMessage()));
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(Map.of("error", e.getMessage()));
        }
    }

    @PostMapping(value = "/projet/{projetId}", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<?> rejectProjectMessageFile(@PathVariable Long projetId,
            @RequestPart(value = "file", required = false) MultipartFile file) {
        return ResponseEntity.badRequest().body(Map.of("error", "Les messages sont textuels. Déposez le fichier dans l’onglet Documents."));
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Espace entreprise : conversations par volet
    // ─────────────────────────────────────────────────────────────────────────

    @GetMapping("/entreprise/conversations")
    public ResponseEntity<?> getConversations(
            @AuthenticationPrincipal Utilisateur principalUser,
            @RequestHeader(value = "Authorization", required = false) String authHeader
    ) {
        try {
            Utilisateur currentUser = resolveUser(principalUser, authHeader);
            List<ConversationResponse> list = messageService.listConversationsEntreprise(currentUser);
            return ResponseEntity.ok(list);
        } catch (SecurityException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", e.getMessage()));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", e.getMessage()));
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(Map.of("error", e.getMessage()));
        }
    }

    @GetMapping("/entreprise/non-lus")
    public ResponseEntity<?> countNonLusEntreprise(
            @AuthenticationPrincipal Utilisateur principalUser,
            @RequestHeader(value = "Authorization", required = false) String authHeader
    ) {
        try {
            Utilisateur currentUser = resolveUser(principalUser, authHeader);
            long nonLus = messageService.countNonLusEntreprise(currentUser);
            return ResponseEntity.ok(Map.of("nonLus", nonLus));
        } catch (SecurityException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", e.getMessage()));
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(Map.of("error", e.getMessage()));
        }
    }

    @GetMapping("/entreprise/volet/{voletId}")
    public ResponseEntity<?> getMessagesByVolet(
            @PathVariable Long voletId,
            @AuthenticationPrincipal Utilisateur principalUser,
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestParam(value = "apresId", required = false) Long apresId,
            @RequestParam(value = "marquerLu", defaultValue = "true") boolean marquerLu
    ) {
        try {
            Utilisateur currentUser = resolveUser(principalUser, authHeader);
            List<MessageResponse> list = apresId == null && marquerLu
                    ? messageService.getMessagesByVolet(voletId, currentUser)
                    : messageService.getMessagesByVolet(voletId, currentUser, apresId, marquerLu);
            return ResponseEntity.ok(list);
        } catch (SecurityException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", e.getMessage()));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", e.getMessage()));
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(Map.of("error", e.getMessage()));
        }
    }

    @PostMapping("/entreprise/volet/{voletId}")
    public ResponseEntity<?> createMessageForVolet(
            @PathVariable Long voletId,
            @Valid @RequestBody CreateMessageRequest request,
            @AuthenticationPrincipal Utilisateur principalUser,
            @RequestHeader(value = "Authorization", required = false) String authHeader
    ) {
        try {
            Utilisateur currentUser = resolveUser(principalUser, authHeader);
            MessageResponse resp = messageService.createMessageForVolet(voletId, request, currentUser);
            return ResponseEntity.ok(resp);
        } catch (SecurityException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", e.getMessage()));
        } catch (IllegalStateException e) {
            return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(Map.of("error", e.getMessage()));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", e.getMessage()));
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(Map.of("error", e.getMessage()));
        }
    }

    @PostMapping(value = "/entreprise/volet/{voletId}", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<?> rejectVoletMessageFile(@PathVariable Long voletId,
            @RequestPart(value = "file", required = false) MultipartFile file) {
        return ResponseEntity.badRequest().body(Map.of("error", "Les messages sont textuels. Déposez le fichier dans l’onglet Documents."));
    }

    @PostMapping("/entreprise/volet/{voletId}/lu")
    public ResponseEntity<?> marquerVoletLu(
            @PathVariable Long voletId,
            @AuthenticationPrincipal Utilisateur principalUser,
            @RequestHeader(value = "Authorization", required = false) String authHeader
    ) {
        try {
            Utilisateur currentUser = resolveUser(principalUser, authHeader);
            messageService.marquerVoletLu(currentUser, voletId);
            return ResponseEntity.ok(Map.of("lu", true));
        } catch (SecurityException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", e.getMessage()));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", e.getMessage()));
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(Map.of("error", e.getMessage()));
        }
    }

    @PutMapping("/{messageId}")
    public ResponseEntity<?> modifierMessage(
            @PathVariable Long messageId,
            @Valid @RequestBody UpdateMessageRequest request,
            @AuthenticationPrincipal Utilisateur principalUser,
            @RequestHeader(value = "Authorization", required = false) String authHeader
    ) {
        try {
            Utilisateur currentUser = resolveUser(principalUser, authHeader);
            return ResponseEntity.ok(messageService.modifierMessage(messageId, request, currentUser));
        } catch (SecurityException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", e.getMessage()));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", e.getMessage()));
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(Map.of("error", e.getMessage()));
        }
    }

    @DeleteMapping({"/{messageId}", "/entreprise/{messageId}"})
    public ResponseEntity<?> supprimerMessage(
            @PathVariable Long messageId,
            @AuthenticationPrincipal Utilisateur principalUser,
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestBody(required = false) DeleteMessageRequest request
    ) {
        try {
            Utilisateur currentUser = resolveUser(principalUser, authHeader);
            messageService.supprimerMessage(messageId, currentUser, request != null ? request.getMotif() : null);
            return ResponseEntity.ok(Map.of("supprime", true));
        } catch (SecurityException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", e.getMessage()));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", e.getMessage()));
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
