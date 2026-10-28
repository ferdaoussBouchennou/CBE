package com.spring.backend.controller;

import com.spring.backend.dto.workflow.CreateWorkflowRequest;
import com.spring.backend.dto.workflow.UpdateWorkflowRequest;
import com.spring.backend.dto.workflow.WorkflowResponse;
import com.spring.backend.entity.Utilisateur;
import com.spring.backend.repository.UtilisateurRepository;
import com.spring.backend.service.JwtService;
import com.spring.backend.service.WorkflowService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/workflows")
@RequiredArgsConstructor
public class WorkflowController {

    private final WorkflowService workflowService;
    private final UtilisateurRepository utilisateurRepository;
    private final JwtService jwtService;

    @GetMapping
    public ResponseEntity<?> getAllWorkflows(
            @AuthenticationPrincipal Utilisateur principal,
            @RequestHeader(value = "Authorization", required = false) String authHeader) {
        try {
            Utilisateur user = resolveUser(principal, authHeader);
            List<WorkflowResponse> list = workflowService.getAllWorkflows(user);
            return ResponseEntity.ok(list);
        } catch (IllegalArgumentException e) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", e.getMessage()));
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("error", "Erreur lors de la récupération des workflows: " + e.getMessage()));
        }
    }

    @GetMapping("/{id}")
    public ResponseEntity<?> getWorkflowById(
            @AuthenticationPrincipal Utilisateur principal,
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @PathVariable Long id) {
        try {
            Utilisateur user = resolveUser(principal, authHeader);
            WorkflowResponse response = workflowService.getWorkflowById(user, id);
            return ResponseEntity.ok(response);
        } catch (IllegalArgumentException e) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", e.getMessage()));
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("error", "Erreur: " + e.getMessage()));
        }
    }

    @PostMapping
    public ResponseEntity<?> createWorkflow(
            @AuthenticationPrincipal Utilisateur principal,
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @Valid @RequestBody CreateWorkflowRequest request) {
        try {
            Utilisateur user = resolveUser(principal, authHeader);
            WorkflowResponse response = workflowService.createWorkflow(user, request);
            return ResponseEntity.status(HttpStatus.CREATED).body(response);
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("error", "Erreur lors de la création du workflow: " + e.getMessage()));
        }
    }

    @PutMapping("/{id}")
    public ResponseEntity<?> updateWorkflow(
            @AuthenticationPrincipal Utilisateur principal,
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @PathVariable Long id,
            @Valid @RequestBody UpdateWorkflowRequest request) {
        try {
            Utilisateur user = resolveUser(principal, authHeader);
            WorkflowResponse response = workflowService.updateWorkflow(user, id, request);
            return ResponseEntity.ok(response);
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("error", "Erreur lors de la modification du workflow: " + e.getMessage()));
        }
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<?> deleteWorkflow(
            @AuthenticationPrincipal Utilisateur principal,
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @PathVariable Long id) {
        try {
            Utilisateur user = resolveUser(principal, authHeader);
            workflowService.deleteWorkflow(user, id);
            return ResponseEntity.ok(Map.of("message", "Workflow supprimé avec succès."));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", e.getMessage()));
        } catch (IllegalStateException e) {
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
