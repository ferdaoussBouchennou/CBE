package com.spring.backend.controller;

import com.spring.backend.dto.project.ProjectCreateRequest;
import com.spring.backend.dto.project.ProjectAssignmentRequest;
import com.spring.backend.dto.project.ProjectResponseDto;
import com.spring.backend.dto.project.StepDecisionRequest;
import com.spring.backend.dto.project.StepDto;
import com.spring.backend.entity.Utilisateur;
import com.spring.backend.repository.UtilisateurRepository;
import com.spring.backend.service.JwtService;
import com.spring.backend.service.ProjectService;
import com.spring.backend.service.DemandeService;
import com.spring.backend.service.DemandeNotFoundException;
import jakarta.validation.Valid;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/projects")
@Slf4j
public class ProjectController {

    private final ProjectService projectService;
    private final DemandeService demandeService;
    private final UtilisateurRepository utilisateurRepository;
    private final JwtService jwtService;

    @Autowired
    public ProjectController(ProjectService projectService, DemandeService demandeService,
                             UtilisateurRepository utilisateurRepository, JwtService jwtService) {
        this.projectService = projectService;
        this.demandeService = demandeService;
        this.utilisateurRepository = utilisateurRepository;
        this.jwtService = jwtService;
    }

    /** Backward-compatible constructor used by standalone controller tests. */
    public ProjectController(ProjectService projectService, UtilisateurRepository utilisateurRepository, JwtService jwtService) {
        this(projectService, null, utilisateurRepository, jwtService);
    }

    /**
     * 1. GET /api/projects
     * Liste tous les projets accessibles par l'utilisateur connecté
     */
    @GetMapping
    public ResponseEntity<?> getAllProjects(
            @AuthenticationPrincipal Utilisateur principalUser,
            @RequestHeader(value = "Authorization", required = false) String authHeader
    ) {
        try {
            Utilisateur currentUser = resolveUser(principalUser, authHeader);
            List<ProjectResponseDto> projects = projectService.getAllProjects(currentUser);
            return ResponseEntity.ok(projects);
        } catch (SecurityException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", e.getMessage()));
        } catch (Exception e) {
            log.error("Erreur getAllProjects: ", e);
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("error", "Erreur lors de la récupération des projets: " + e.getMessage()));
        }
    }

    @GetMapping("/next-code")
    public ResponseEntity<?> getNextProjectCode(
            @AuthenticationPrincipal Utilisateur principalUser,
            @RequestHeader(value = "Authorization", required = false) String authHeader
    ) {
        try {
            Utilisateur currentUser = resolveUser(principalUser, authHeader);
            return ResponseEntity.ok(Map.of("code", projectService.suggestNextCode(currentUser)));
        } catch (SecurityException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", e.getMessage()));
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("error", "Erreur génération du code projet: " + e.getMessage()));
        }
    }

    /**
     * 2. GET /api/projects/{id}
     * Récupère les détails complets d'un projet avec ses volets et étapes
     */
    @GetMapping("/{id}")
    public ResponseEntity<?> getProjectById(
            @PathVariable Long id,
            @AuthenticationPrincipal Utilisateur principalUser,
            @RequestHeader(value = "Authorization", required = false) String authHeader
    ) {
        try {
            Utilisateur currentUser = resolveUser(principalUser, authHeader);
            ProjectResponseDto project = projectService.getProjectById(id, currentUser);
            return ResponseEntity.ok(project);
        } catch (SecurityException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", e.getMessage()));
        } catch (IllegalArgumentException e) {
            HttpStatus status = e.getMessage() != null && e.getMessage().contains("introuvable")
                    ? HttpStatus.NOT_FOUND : HttpStatus.BAD_REQUEST;
            return ResponseEntity.status(status).body(Map.of("error", e.getMessage()));
        } catch (Exception e) {
            log.error("Erreur getProjectById: ", e);
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("error", "Erreur lors de la récupération du projet: " + e.getMessage()));
        }
    }

    @PostMapping("/tasks/{taskId}/manager-transition")
    public ResponseEntity<?> managerTaskTransition(@PathVariable Long taskId,
            @RequestBody Map<String, String> body,
            @AuthenticationPrincipal Utilisateur principalUser,
            @RequestHeader(value = "Authorization", required = false) String authHeader) {
        try {
            Utilisateur user = resolveUser(principalUser, authHeader);
            return ResponseEntity.ok(projectService.managerTaskTransition(taskId, body.get("statut"), body.get("motif"), user));
        } catch (SecurityException ex) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", ex.getMessage()));
        } catch (IllegalArgumentException ex) {
            HttpStatus status = ex.getMessage() != null && ex.getMessage().contains("introuvable")
                    ? HttpStatus.NOT_FOUND : HttpStatus.BAD_REQUEST;
            return ResponseEntity.status(status).body(Map.of("error", ex.getMessage()));
        }
    }

    /**
     * 3. POST /api/projects
     * Création d'un projet avec volet client, volets partenaires et workflows
     */
    @PostMapping
    public ResponseEntity<?> createProject(
            @Valid @RequestBody ProjectCreateRequest request,
            @AuthenticationPrincipal Utilisateur principalUser,
            @RequestHeader(value = "Authorization", required = false) String authHeader
    ) {
        try {
            Utilisateur currentUser = resolveUser(principalUser, authHeader);
            if (request.getDemandeId() != null) {
                return ResponseEntity.status(HttpStatus.CREATED)
                        .body(demandeService.convertirAvecProjet(currentUser, request.getDemandeId(), request));
            }
            ProjectResponseDto created = projectService.createProject(request, currentUser);
            return ResponseEntity.status(HttpStatus.CREATED).body(created);
        } catch (SecurityException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", e.getMessage()));
        } catch (DemandeNotFoundException e) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", e.getMessage()));
        } catch (IllegalStateException e) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("error", e.getMessage()));
        } catch (com.spring.backend.service.DuplicatePartnerAssociationException e) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("error", e.getMessage()));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(Map.of("error", e.getMessage()));
        } catch (Exception e) {
            log.error("Erreur createProject: ", e);
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("error", "Erreur lors de la création du projet: " + e.getMessage()));
        }
    }

    /**
     * 4. PATCH /api/projects/{id}/status
     * Met à jour le statut d'un projet
     */
    @PatchMapping("/{id}/status")
    public ResponseEntity<?> updateProjectStatus(
            @PathVariable Long id,
            @RequestBody Map<String, String> body,
            @AuthenticationPrincipal Utilisateur principalUser,
            @RequestHeader(value = "Authorization", required = false) String authHeader
    ) {
        try {
            Utilisateur currentUser = resolveUser(principalUser, authHeader);
            String newStatus = body.get("statut");
            if (newStatus == null || newStatus.isBlank()) {
                return ResponseEntity.badRequest().body(Map.of("error", "Le statut est obligatoire."));
            }
            ProjectResponseDto updated = projectService.updateProjectStatus(id, newStatus, currentUser);
            return ResponseEntity.ok(updated);
        } catch (SecurityException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", e.getMessage()));
        } catch (IllegalArgumentException e) {
            HttpStatus status = e.getMessage() != null && e.getMessage().contains("introuvable")
                    ? HttpStatus.NOT_FOUND : HttpStatus.BAD_REQUEST;
            return ResponseEntity.status(status).body(Map.of("error", e.getMessage()));
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("error", "Erreur lors de la mise à jour du statut: " + e.getMessage()));
        }
    }

    @PutMapping("/{id}/assignments")
    public ResponseEntity<?> updateProjectAssignments(
            @PathVariable Long id,
            @Valid @RequestBody ProjectAssignmentRequest request,
            @AuthenticationPrincipal Utilisateur principalUser,
            @RequestHeader(value = "Authorization", required = false) String authHeader) {
        try {
            Utilisateur currentUser = resolveUser(principalUser, authHeader);
            return ResponseEntity.ok(projectService.updateProjectAssignments(id, request, currentUser));
        } catch (SecurityException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", e.getMessage()));
        } catch (com.spring.backend.service.DuplicatePartnerAssociationException e) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("error", e.getMessage()));
        } catch (IllegalStateException e) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("error", e.getMessage()));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        } catch (Exception e) {
            log.error("Erreur technique lors de la mise à jour des affectations du projet {}", id, e);
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("error", "Impossible d’enregistrer les affectations pour le moment. Réessayez plus tard."));
        }
    }

    @PostMapping("/{projectId}/volets/{voletId}/remplacer-partenaire")
    public ResponseEntity<?> replacePartner(@PathVariable Long projectId, @PathVariable Long voletId,
            @Valid @RequestBody com.spring.backend.dto.project.PartnerChangeRequest request,
            @AuthenticationPrincipal Utilisateur principalUser,
            @RequestHeader(value = "Authorization", required = false) String authHeader) {
        try { return ResponseEntity.ok(projectService.replacePartner(projectId, voletId, request, resolveUser(principalUser, authHeader))); }
        catch (SecurityException e) { return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", e.getMessage())); }
        catch (com.spring.backend.service.DuplicatePartnerAssociationException | IllegalStateException e) { return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("error", e.getMessage())); }
        catch (IllegalArgumentException e) { return ResponseEntity.badRequest().body(Map.of("error", e.getMessage())); }
    }

    @PostMapping("/{projectId}/volets/{voletId}/changement-partenaire")
    public ResponseEntity<?> changePartnerWorkflow(@PathVariable Long projectId, @PathVariable Long voletId,
            @Valid @RequestBody com.spring.backend.dto.project.PartnerChangeRequest request,
            @AuthenticationPrincipal Utilisateur principalUser,
            @RequestHeader(value = "Authorization", required = false) String authHeader) {
        try { return ResponseEntity.ok(projectService.changePartnerWorkflow(projectId, voletId, request, resolveUser(principalUser, authHeader))); }
        catch (SecurityException e) { return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", e.getMessage())); }
        catch (com.spring.backend.service.DuplicatePartnerAssociationException | IllegalStateException e) { return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("error", e.getMessage())); }
        catch (IllegalArgumentException e) { return ResponseEntity.badRequest().body(Map.of("error", e.getMessage())); }
    }

    /**
     * 5. PATCH /api/projects/steps/{stepId}/decision
     * Action sur un sujet d'échange (message, soumission, validation, réouverture)
     */
    @PostMapping("/steps/{stepId}/decision")
    public ResponseEntity<?> makeStepDecisionPost(
            @PathVariable Long stepId,
            @Valid @RequestBody StepDecisionRequest request,
            @AuthenticationPrincipal Utilisateur principalUser,
            @RequestHeader(value = "Authorization", required = false) String authHeader
    ) {
        return makeStepDecision(stepId, request, principalUser, authHeader);
    }

    @PatchMapping("/steps/{stepId}/decision")
    public ResponseEntity<?> makeStepDecision(
            @PathVariable Long stepId,
            @Valid @RequestBody StepDecisionRequest request,
            @AuthenticationPrincipal Utilisateur principalUser,
            @RequestHeader(value = "Authorization", required = false) String authHeader
    ) {
        try {
            Utilisateur currentUser = resolveUser(principalUser, authHeader);
            StepDto updatedStep = projectService.makeStepDecision(stepId, request, currentUser);
            return ResponseEntity.ok(updatedStep);
        } catch (SecurityException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", e.getMessage()));
        } catch (IllegalArgumentException e) {
            String msg = e.getMessage() != null ? e.getMessage() : "";
            HttpStatus status = msg.toLowerCase().contains("introuvable") ? HttpStatus.NOT_FOUND : HttpStatus.BAD_REQUEST;
            return ResponseEntity.status(status).body(Map.of("error", e.getMessage()));
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("error", "Erreur décision étape: " + e.getMessage()));
        }
    }

    @PostMapping("/{projectId}/volets/{voletId}/sujets")
    public ResponseEntity<?> createSujet(
            @PathVariable Long projectId,
            @PathVariable Long voletId,
            @Valid @RequestBody com.spring.backend.dto.project.SujetCreateRequest request,
            @AuthenticationPrincipal Utilisateur principalUser,
            @RequestHeader(value = "Authorization", required = false) String authHeader
    ) {
        try {
            Utilisateur currentUser = resolveUser(principalUser, authHeader);
            return ResponseEntity.status(HttpStatus.CREATED)
                    .body(projectService.createSujet(projectId, voletId, request, currentUser));
        } catch (SecurityException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", e.getMessage()));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("error", e.getMessage()));
        }
    }

    @GetMapping("/sujets/{sujetId}/fil")
    public ResponseEntity<?> getSujetFil(
            @PathVariable Long sujetId,
            @AuthenticationPrincipal Utilisateur principalUser,
            @RequestHeader(value = "Authorization", required = false) String authHeader
    ) {
        try {
            Utilisateur currentUser = resolveUser(principalUser, authHeader);
            return ResponseEntity.ok(projectService.getSujetFil(sujetId, currentUser));
        } catch (SecurityException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", e.getMessage()));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", e.getMessage()));
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("error", e.getMessage()));
        }
    }

    /**
     * 6. GET /api/projects/managers
     * Récupère la liste des managers disponibles dans l'entreprise
     */
    @GetMapping("/managers")
    public ResponseEntity<?> getAvailableManagers(
            @AuthenticationPrincipal Utilisateur principalUser,
            @RequestParam(required = false) Long projectId,
            @RequestParam(defaultValue = "false") boolean includeInactive,
            @RequestHeader(value = "Authorization", required = false) String authHeader
    ) {
        try {
            Utilisateur currentUser = resolveUser(principalUser, authHeader);
            List<Map<String, Object>> managers = projectService.getAvailableManagers(currentUser, includeInactive, projectId);
            return ResponseEntity.ok(managers);
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("error", "Erreur récupération managers: " + e.getMessage()));
        }
    }

    /**
     * 7. POST /api/projects/managers
     * Permet à l'Admin de créer un nouveau manager
     */
    @PostMapping("/managers")
    public ResponseEntity<?> createManager(
            @Valid @RequestBody com.spring.backend.dto.project.CreateManagerRequest request,
            @AuthenticationPrincipal Utilisateur principalUser,
            @RequestHeader(value = "Authorization", required = false) String authHeader
    ) {
        try {
            Utilisateur currentUser = resolveUser(principalUser, authHeader);
            Map<String, Object> created = projectService.createManager(request, currentUser);
            return ResponseEntity.status(HttpStatus.CREATED).body(created);
        } catch (SecurityException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", e.getMessage()));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(Map.of("error", e.getMessage()));
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("error", "Erreur lors de la création du manager: " + e.getMessage()));
        }
    }

    /**
     * 8. GET /api/projects/{projectId}/volets/{voletId}/tasks
     * Liste des tâches d'un volet
     */
    @GetMapping("/{projectId}/volets/{voletId}/tasks")
    public ResponseEntity<?> getTasksForVolet(
            @PathVariable Long projectId,
            @PathVariable Long voletId,
            @AuthenticationPrincipal Utilisateur principalUser,
            @RequestHeader(value = "Authorization", required = false) String authHeader
    ) {
        try {
            Utilisateur currentUser = resolveUser(principalUser, authHeader);
            List<com.spring.backend.dto.project.TaskResponseDto> tasks = projectService.getTasksForVolet(projectId, voletId, currentUser);
            return ResponseEntity.ok(tasks);
        } catch (SecurityException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", e.getMessage()));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", e.getMessage()));
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("error", e.getMessage()));
        }
    }

    /**
     * 9. POST /api/projects/{projectId}/volets/{voletId}/tasks
     * Création d'une tâche dans un volet
     */
    @PostMapping("/{projectId}/volets/{voletId}/tasks")
    public ResponseEntity<?> createTask(
            @PathVariable Long projectId,
            @PathVariable Long voletId,
            @Valid @RequestBody com.spring.backend.dto.project.TaskCreateRequest request,
            @AuthenticationPrincipal Utilisateur principalUser,
            @RequestHeader(value = "Authorization", required = false) String authHeader
    ) {
        try {
            Utilisateur currentUser = resolveUser(principalUser, authHeader);
            com.spring.backend.dto.project.TaskResponseDto task = projectService.createTask(projectId, voletId, request, currentUser);
            return ResponseEntity.status(HttpStatus.CREATED).body(task);
        } catch (SecurityException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", e.getMessage()));
        } catch (IllegalStateException | IllegalArgumentException e) {
            // Projet clôturé, volet fermé, responsable non conforme, échéance passée…
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("error", e.getMessage()));
        }
    }

    /**
     * 10. PATCH /api/projects/tasks/{taskId}/status
     * Met à jour le statut d'une tâche (A_FAIRE, EN_COURS, TERMINEE)
     */
    @PatchMapping("/tasks/{taskId}/status")
    public ResponseEntity<?> updateTaskStatus(
            @PathVariable Long taskId,
            @RequestBody Map<String, String> body,
            @AuthenticationPrincipal Utilisateur principalUser,
            @RequestHeader(value = "Authorization", required = false) String authHeader
    ) {
        try {
            Utilisateur currentUser = resolveUser(principalUser, authHeader);
            String newStatus = body.get("statut");
            com.spring.backend.dto.project.TaskResponseDto updated = projectService.updateTaskStatus(taskId, newStatus, currentUser);
            return ResponseEntity.ok(updated);
        } catch (SecurityException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", e.getMessage()));
        } catch (IllegalArgumentException e) {
            HttpStatus status = e.getMessage() != null && e.getMessage().contains("introuvable")
                    ? HttpStatus.NOT_FOUND : HttpStatus.BAD_REQUEST;
            return ResponseEntity.status(status).body(Map.of("error", e.getMessage()));
        } catch (IllegalStateException e) {
            return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(Map.of("error", e.getMessage()));
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("error", e.getMessage()));
        }
    }

    // ────────────────────── Helper Authentification ──────────────────────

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
