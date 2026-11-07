package com.spring.backend.controller;

import com.spring.backend.dto.workflow.WorkflowModeleDto;
import com.spring.backend.entity.Utilisateur;
import com.spring.backend.service.WorkflowModeleService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/workflow-modeles")
@RequiredArgsConstructor
public class WorkflowModeleController {

    private final WorkflowModeleService workflowModeleService;

    /** GET /api/workflow-modeles — liste tous les modèles de l'entreprise (Admin + Manager) */
    @GetMapping
    public ResponseEntity<List<WorkflowModeleDto.Response>> getAll(
            @AuthenticationPrincipal Utilisateur currentUser) {
        return ResponseEntity.ok(workflowModeleService.getAll(currentUser));
    }

    /** POST /api/workflow-modeles — crée un nouveau modèle (Admin uniquement) */
    @PostMapping
    public ResponseEntity<WorkflowModeleDto.Response> create(
            @AuthenticationPrincipal Utilisateur currentUser,
            @RequestBody WorkflowModeleDto.Request request) {
        WorkflowModeleDto.Response created = workflowModeleService.create(currentUser, request);
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    /** PUT /api/workflow-modeles/{id} — modifie un modèle (Admin uniquement) */
    @PutMapping("/{id}")
    public ResponseEntity<WorkflowModeleDto.Response> update(
            @AuthenticationPrincipal Utilisateur currentUser,
            @PathVariable Long id,
            @RequestBody WorkflowModeleDto.Request request) {
        return ResponseEntity.ok(workflowModeleService.update(currentUser, id, request));
    }

    /** DELETE /api/workflow-modeles/{id} — supprime un modèle (Admin uniquement) */
    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(
            @AuthenticationPrincipal Utilisateur currentUser,
            @PathVariable Long id) {
        workflowModeleService.delete(currentUser, id);
        return ResponseEntity.noContent().build();
    }

    @PatchMapping("/{id}/archive")
    public ResponseEntity<WorkflowModeleDto.Response> archive(
            @AuthenticationPrincipal Utilisateur currentUser,
            @PathVariable Long id,
            @RequestBody Map<String, Boolean> body) {
        return ResponseEntity.ok(workflowModeleService.archive(currentUser, id, !Boolean.FALSE.equals(body.get("archive"))));
    }

    /**
     * POST /api/workflow-modeles/{id}/apply — applique un modèle à un volet (Admin + Manager)
     * Body: { "voletId": 42 }
     */
    @PostMapping("/{id}/apply")
    public ResponseEntity<Map<String, String>> applyToVolet(
            @AuthenticationPrincipal Utilisateur currentUser,
            @PathVariable Long id,
            @RequestBody WorkflowModeleDto.ApplyRequest request) {
        workflowModeleService.applyToVolet(currentUser, id, request.getVoletId(), Boolean.TRUE.equals(request.getConfirmReplacement()));
        return ResponseEntity.ok(Map.of("message", "Modèle appliqué avec succès."));
    }

    @GetMapping("/volets/{voletId}/history")
    public ResponseEntity<?> history(@AuthenticationPrincipal Utilisateur user, @PathVariable Long voletId) {
        return ResponseEntity.ok(workflowModeleService.history(user, voletId));
    }

    @PostMapping("/volets/{voletId}/empty")
    public ResponseEntity<?> createEmpty(@AuthenticationPrincipal Utilisateur user, @PathVariable Long voletId) {
        workflowModeleService.createEmpty(user, voletId);
        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of("message", "Workflow vide créé."));
    }

    @PostMapping("/volets/{voletId}/close")
    public ResponseEntity<?> close(@AuthenticationPrincipal Utilisateur user, @PathVariable Long voletId) {
        workflowModeleService.close(user, voletId);
        return ResponseEntity.ok(Map.of("message", "Workflow clôturé et conservé dans l’historique."));
    }

    @PostMapping("/volets/{voletId}/steps")
    public ResponseEntity<?> addStep(@AuthenticationPrincipal Utilisateur user, @PathVariable Long voletId,
                                     @RequestBody WorkflowModeleDto.EtapeModele request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(workflowModeleService.addStep(user, voletId, request));
    }

    @PutMapping("/volets/{voletId}/steps/{stepId}")
    public ResponseEntity<?> updateStep(@AuthenticationPrincipal Utilisateur user, @PathVariable Long voletId,
                                        @PathVariable Long stepId, @RequestBody WorkflowModeleDto.EtapeModele request) {
        return ResponseEntity.ok(workflowModeleService.updateStep(user, voletId, stepId, request));
    }

    @DeleteMapping("/volets/{voletId}/steps/{stepId}")
    public ResponseEntity<?> deleteStep(@AuthenticationPrincipal Utilisateur user, @PathVariable Long voletId,
                                        @PathVariable Long stepId) {
        workflowModeleService.deleteStep(user, voletId, stepId);
        return ResponseEntity.noContent().build();
    }
}

