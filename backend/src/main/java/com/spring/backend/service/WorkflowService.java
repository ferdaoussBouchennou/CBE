package com.spring.backend.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.spring.backend.dto.workflow.CreateWorkflowRequest;
import com.spring.backend.dto.workflow.UpdateWorkflowRequest;
import com.spring.backend.dto.workflow.WorkflowResponse;
import com.spring.backend.dto.workflow.WorkflowStepDto;
import com.spring.backend.entity.Projet;
import com.spring.backend.entity.Utilisateur;
import com.spring.backend.entity.Volet;
import com.spring.backend.entity.WorkflowEtape;
import com.spring.backend.entity.WorkflowInstance;
import com.spring.backend.entity.WorkflowModele;
import com.spring.backend.repository.ProjetRepository;
import com.spring.backend.repository.VoletRepository;
import com.spring.backend.repository.WorkflowEtapeRepository;
import com.spring.backend.repository.WorkflowModeleRepository;
import com.spring.backend.repository.WorkflowInstanceRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.List;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
public class WorkflowService {

    private final WorkflowModeleRepository workflowModeleRepository;
    private final WorkflowEtapeRepository workflowEtapeRepository;
    private final ProjetRepository projetRepository;
    private final VoletRepository voletRepository;
    private final JournalAuditService auditService;
    private final ObjectMapper objectMapper;
    private final WorkflowInstanceRepository workflowInstanceRepository;

    @Transactional
    public List<WorkflowResponse> getAllWorkflows(Utilisateur currentUser) {
        Long entrepriseId = currentUser.getEntreprise().getId();
        List<WorkflowModele> models = workflowModeleRepository.findByEntrepriseIdOrderByCreatedAtDesc(entrepriseId);

        // Auto-seed default templates if none exist for this company
        if (models.isEmpty()) {
            models = seedDefaultTemplates(currentUser);
        }

        return models.stream()
                .map(this::toResponse)
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public WorkflowResponse getWorkflowById(Utilisateur currentUser, Long id) {
        WorkflowModele modele = workflowModeleRepository.findByIdAndEntrepriseId(id, currentUser.getEntreprise().getId())
                .orElseThrow(() -> new IllegalArgumentException("Modèle de workflow introuvable."));
        return toResponse(modele);
    }

    @Transactional
    public WorkflowResponse createWorkflow(Utilisateur currentUser, CreateWorkflowRequest req) {
        verifyAdmin(currentUser);
        List<WorkflowStepDto> steps = req.getEtapes();
        if (steps == null || steps.isEmpty()) {
            steps = defaultStandardSteps();
        }

        String etapesJson;
        try {
            etapesJson = objectMapper.writeValueAsString(steps);
        } catch (Exception e) {
            log.error("Erreur sérialisation étapes JSON", e);
            etapesJson = "[]";
        }

        WorkflowModele modele = WorkflowModele.builder()
                .entreprise(currentUser.getEntreprise())
                .nom(req.getNom().trim())
                .description(req.getDescription() != null ? req.getDescription().trim() : null)
                .etapes(etapesJson)
                .build();

        modele = workflowModeleRepository.save(modele);

        // If associated with a specific project
        if (req.getProjetId() != null) {
            final WorkflowModele savedModele = modele;
            final List<WorkflowStepDto> finalSteps = steps;
            projetRepository.findByIdAndEntrepriseId(req.getProjetId(), currentUser.getEntreprise().getId())
                    .ifPresent(proj -> {
                        proj.setModeleId(savedModele.getId());
                        projetRepository.save(proj);

                        // Attach steps to project volet client if empty
                        Volet voletClient = voletRepository.findByProjetIdAndType(proj.getId(), "CLIENT").orElse(null);
                        if (voletClient != null) {
                            List<WorkflowEtape> existing = workflowEtapeRepository.findByVoletIdOrderByOrdreAsc(voletClient.getId());
                            if (existing.isEmpty()) {
                                WorkflowInstance instance = workflowInstanceRepository.save(WorkflowInstance.builder()
                                        .volet(voletClient).modeleId(savedModele.getId()).nom(savedModele.getNom())
                                        .statut("ACTIF").activeVoletId(voletClient.getId()).createdBy(currentUser).build());
                                for (int i = 0; i < finalSteps.size(); i++) {
                                    WorkflowStepDto s = finalSteps.get(i);
                                    WorkflowEtape etape = WorkflowEtape.builder()
                                            .volet(voletClient)
                                            .workflowInstance(instance)
                                            .ordre(s.getOrdre() != null ? s.getOrdre() : i + 1)
                                            .nom(s.getNom())
                                            .roleAutorise(s.getRoleAutorise() != null ? s.getRoleAutorise() : "ENTREPRISE")
                                            .actionsPossibles(s.getActionsPossibles() != null ? s.getActionsPossibles() : "APPROUVER,REJETER,DEMANDER_MODIFICATION,ROUVRIR")
                                            .statut(i == 0 ? activeStatusForRole(s.getRoleAutorise()) : "A_VENIR")
                                            .build();
                                    workflowEtapeRepository.save(etape);
                                }
                            }
                        }
                    });
        }

        auditService.logAction(
                currentUser.getEntreprise().getId(),
                currentUser.getId(),
                req.getProjetId(),
                null,
                "WORKFLOW_CREE",
                "WORKFLOW_MODELE",
                modele.getId(),
                "{\"nom\":\"" + modele.getNom() + "\"}",
                null
        );

        return toResponse(modele);
    }

    @Transactional
    public WorkflowResponse updateWorkflow(Utilisateur currentUser, Long id, UpdateWorkflowRequest req) {
        verifyAdmin(currentUser);
        WorkflowModele modele = workflowModeleRepository.findByIdAndEntrepriseId(id, currentUser.getEntreprise().getId())
                .orElseThrow(() -> new IllegalArgumentException("Modèle de workflow introuvable."));

        if (req.getNom() != null && !req.getNom().trim().isEmpty()) {
            modele.setNom(req.getNom().trim());
        }
        if (req.getDescription() != null) {
            modele.setDescription(req.getDescription().trim());
        }
        if (req.getEtapes() != null && !req.getEtapes().isEmpty()) {
            try {
                modele.setEtapes(objectMapper.writeValueAsString(req.getEtapes()));
            } catch (Exception e) {
                log.error("Erreur sérialisation étapes JSON", e);
            }
        }

        modele = workflowModeleRepository.save(modele);

        auditService.logAction(
                currentUser.getEntreprise().getId(),
                currentUser.getId(),
                null,
                null,
                "WORKFLOW_MODIFIE",
                "WORKFLOW_MODELE",
                modele.getId(),
                "{\"nom\":\"" + modele.getNom() + "\"}",
                null
        );

        return toResponse(modele);
    }

    @Transactional
    public void deleteWorkflow(Utilisateur currentUser, Long id) {
        verifyAdmin(currentUser);
        WorkflowModele modele = workflowModeleRepository.findByIdAndEntrepriseId(id, currentUser.getEntreprise().getId())
                .orElseThrow(() -> new IllegalArgumentException("Modèle de workflow introuvable."));

        long usage = workflowInstanceRepository.countByModeleId(modele.getId());
        if (usage > 0) {
            modele.setArchive(true);
            workflowModeleRepository.save(modele);
            auditService.logAction(
                    currentUser.getEntreprise().getId(), currentUser.getId(), null, null,
                    "WORKFLOW_ARCHIVE", "WORKFLOW_MODELE", id,
                    "{\"nom\":\"" + modele.getNom() + "\",\"utiliseDans\":" + usage + "}", null
            );
            return;
        }

        workflowModeleRepository.delete(modele);

        auditService.logAction(
                currentUser.getEntreprise().getId(),
                currentUser.getId(),
                null,
                null,
                "WORKFLOW_SUPPRIME",
                "WORKFLOW_MODELE",
                id,
                "{\"nom\":\"" + modele.getNom() + "\"}",
                null
        );
    }

    private void verifyAdmin(Utilisateur user) {
        if (user == null || !"ENTREPRISE".equalsIgnoreCase(user.getRole()) || !"ADMIN".equalsIgnoreCase(user.getProfil()) || user.getEntreprise() == null)
            throw new SecurityException("La gestion des modèles est réservée à l'Admin de l'entreprise.");
    }

    private WorkflowResponse toResponse(WorkflowModele m) {
        List<WorkflowStepDto> steps = new ArrayList<>();
        try {
            if (m.getEtapes() != null && !m.getEtapes().isBlank()) {
                steps = objectMapper.readValue(m.getEtapes(), new TypeReference<List<WorkflowStepDto>>() {});
            }
        } catch (Exception e) {
            log.warn("Impossible de parser les étapes JSON pour le modèle {}: {}", m.getId(), e.getMessage());
        }

        long projetsCount = projetRepository.countByModeleId(m.getId());

        return WorkflowResponse.builder()
                .id(m.getId())
                .nom(m.getNom())
                .description(m.getDescription())
                .etapes(steps)
                .projetsCount(projetsCount)
                .createdAt(m.getCreatedAt())
                .updatedAt(m.getUpdatedAt())
                .build();
    }

    private List<WorkflowModele> seedDefaultTemplates(Utilisateur currentUser) {
        List<WorkflowModele> seeded = new ArrayList<>();
        try {
            // Template 1: Cycle de validation standard
            List<WorkflowStepDto> standardSteps = defaultStandardSteps();
            WorkflowModele m1 = WorkflowModele.builder()
                    .entreprise(currentUser.getEntreprise())
                    .nom("Cycle de validation standard")
                    .description("Modèle standard à 4 étapes pour la validation des livrables de projets.")
                    .etapes(objectMapper.writeValueAsString(standardSteps))
                    .build();
            seeded.add(workflowModeleRepository.save(m1));

            // Template 2: Audit & conformité
            List<WorkflowStepDto> auditSteps = List.of(
                    new WorkflowStepDto(1, "Collecte", "ENTREPRISE", null, "APPROUVER,REJETER"),
                    new WorkflowStepDto(2, "Analyse", "ENTREPRISE", null, "APPROUVER,REJETER"),
                    new WorkflowStepDto(3, "Restitution", "CLIENT", null, "APPROUVER,REJETER"),
                    new WorkflowStepDto(4, "Approbation", "ENTREPRISE", null, "APPROUVER,REJETER")
            );
            WorkflowModele m2 = WorkflowModele.builder()
                    .entreprise(currentUser.getEntreprise())
                    .nom("Audit & conformité")
                    .description("Parcours d'audit réglementaire, contrôle et approbation finale.")
                    .etapes(objectMapper.writeValueAsString(auditSteps))
                    .build();
            seeded.add(workflowModeleRepository.save(m2));

        } catch (Exception e) {
            log.error("Erreur lors de l'initialisation des templates de workflow", e);
        }
        return seeded;
    }

    private String activeStatusForRole(String role) {
        String normalized = role == null ? "" : role.toUpperCase();
        return normalized.contains("CLIENT") || normalized.contains("PARTENAIRE") || normalized.contains("DOUBLE")
                ? "EN_ATTENTE_VALIDATION" : "EN_COURS";
    }

    private List<WorkflowStepDto> defaultStandardSteps() {
        return List.of(
                new WorkflowStepDto(1, "Cadrage", "ENTREPRISE", null, "APPROUVER,REJETER"),
                new WorkflowStepDto(2, "Production", "ENTREPRISE", null, "APPROUVER,REJETER"),
                new WorkflowStepDto(3, "Recette", "CLIENT", null, "APPROUVER,REJETER"),
                new WorkflowStepDto(4, "Validation", "ENTREPRISE", null, "APPROUVER,REJETER")
        );
    }
}
