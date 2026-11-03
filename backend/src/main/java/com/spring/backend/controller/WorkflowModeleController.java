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

    /**
     * POST /api/workflow-modeles/{id}/apply — applique un modèle à un volet (Admin + Manager)
     * Body: { "voletId": 42 }
     */
    @PostMapping("/{id}/apply")
    public ResponseEntity<Map<String, String>> applyToVolet(
            @AuthenticationPrincipal Utilisateur currentUser,
            @PathVariable Long id,
            @RequestBody WorkflowModeleDto.ApplyRequest request) {
        workflowModeleService.applyToVolet(currentUser, id, request.getVoletId());
        return ResponseEntity.ok(Map.of("message", "Modèle appliqué avec succès."));
    }
}

