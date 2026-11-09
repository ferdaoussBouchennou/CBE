package com.spring.backend.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.spring.backend.dto.workflow.WorkflowModeleDto;
import com.spring.backend.entity.*;
import com.spring.backend.repository.*;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.List;
import java.util.stream.Collectors;

@Service
@Slf4j
public class WorkflowModeleService {

    private final WorkflowModeleRepository workflowModeleRepository;
    private final VoletRepository voletRepository;
    private final WorkflowEtapeRepository workflowEtapeRepository;
    private final ProjetRepository projetRepository;
    private final JournalAuditService journalAuditService;
    private final WorkflowInstanceRepository workflowInstanceRepository;
    private final ObjectMapper objectMapper;

    @Autowired
    public WorkflowModeleService(WorkflowModeleRepository workflowModeleRepository,
                                 VoletRepository voletRepository,
                                 WorkflowEtapeRepository workflowEtapeRepository,
                                 ProjetRepository projetRepository,
                                 JournalAuditService journalAuditService,
                                 WorkflowInstanceRepository workflowInstanceRepository) {
        this.workflowModeleRepository = workflowModeleRepository;
        this.voletRepository = voletRepository;
        this.workflowEtapeRepository = workflowEtapeRepository;
        this.projetRepository = projetRepository;
        this.journalAuditService = journalAuditService;
        this.workflowInstanceRepository = workflowInstanceRepository;
        this.objectMapper = new ObjectMapper();
    }

    // ─── Contrôle d'accès ─────────────────────────────────────────────────────

    private void verifyEnterpriseAccess(Utilisateur user) {
        if (user == null || !"ENTREPRISE".equalsIgnoreCase(user.getRole())) {
            throw new SecurityException("Accès réservé aux collaborateurs de l'entreprise.");
        }
        if (user.getEntreprise() == null) {
            throw new IllegalStateException("L'utilisateur n'est rattaché à aucune entreprise.");
        }
        if (!List.of("ADMIN", "MANAGER").contains(norm(user.getProfil()))) {
            throw new SecurityException("L'accès aux workflows est réservé à l'Admin et aux managers.");
        }
    }

    private void verifyAdminAccess(Utilisateur user) {
        verifyEnterpriseAccess(user);
        if (!"ADMIN".equalsIgnoreCase(user.getProfil())) {
            throw new SecurityException("Seul l'Admin peut créer, modifier ou supprimer des modèles de workflow.");
        }
    }

    // ─── Sérialisation / Désérialisation JSON ──────────────────────────────────

    private List<WorkflowModeleDto.EtapeModele> parseEtapes(String json) {
        if (json == null || json.trim().isEmpty()) {
            return new ArrayList<>();
        }
        try {
            return objectMapper.readValue(json,
                    new TypeReference<List<WorkflowModeleDto.EtapeModele>>() {});
        } catch (Exception e) {
            log.warn("Impossible de parser les étapes du modèle : {}", e.getMessage());
            return new ArrayList<>();
        }
    }

    private String serializeEtapes(List<WorkflowModeleDto.EtapeModele> etapes) {
        if (etapes == null) {
            etapes = new ArrayList<>();
        }
        try {
            List<WorkflowModeleDto.EtapeModele> sansConditions = etapes.stream()
                    .map(e -> WorkflowModeleDto.EtapeModele.builder()
                            .ordre(e.getOrdre())
                            .nom(e.getNom())
                            .description(e.getDescription())
                            .roleAutorise(e.getRoleAutorise())
                            .actionsPossibles(e.getActionsPossibles())
                            .build())
                    .toList();
            return objectMapper.writeValueAsString(sansConditions);
        } catch (Exception e) {
            throw new IllegalArgumentException("Impossible de convertir les étapes en JSON : " + e.getMessage());
        }
    }

    private WorkflowModeleDto.Response toResponse(WorkflowModele m) {
        long count = m.getId() == null ? 0 : workflowInstanceRepository.countByModeleId(m.getId());
        return WorkflowModeleDto.Response.builder()
                .id(m.getId())
                .nom(m.getNom())
                .description(m.getDescription())
                .etapes(parseEtapes(m.getEtapes()))
                .entrepriseId(m.getEntreprise() != null ? m.getEntreprise().getId() : null)
                .voletsCount(count)
                .projetsCount(count)
                .archive(Boolean.TRUE.equals(m.getArchive()))
                .createdAt(m.getCreatedAt())
                .updatedAt(m.getUpdatedAt())
                .build();
    }

    // ─── Opérations CRUD ──────────────────────────────────────────────────────

    /**
     * Retourne tous les modèles de workflow créés en base de données pour l'entreprise connectée.
     * Accessible à l'Admin et au Manager.
     */
    @Transactional(readOnly = true)
    public List<WorkflowModeleDto.Response> getAll(Utilisateur currentUser) {
        verifyEnterpriseAccess(currentUser);
        Long entrepriseId = currentUser.getEntreprise().getId();
        List<WorkflowModele> modeles = workflowModeleRepository.findByEntrepriseIdOrderByCreatedAtDesc(entrepriseId);

        return modeles.stream()
                .map(this::toResponse)
                .collect(Collectors.toList());
    }

    /**
     * Crée un nouveau modèle en base de données (réservé à l'Admin).
     */
    @Transactional
    public WorkflowModeleDto.Response create(Utilisateur currentUser, WorkflowModeleDto.Request request) {
        verifyAdminAccess(currentUser);

        if (request.getNom() == null || request.getNom().trim().isEmpty()) {
            throw new IllegalArgumentException("Le nom du modèle est obligatoire.");
        }

        List<WorkflowModeleDto.EtapeModele> etapes = request.getEtapes() != null
                ? request.getEtapes()
                : new ArrayList<>();

        WorkflowModele modele = WorkflowModele.builder()
                .entreprise(currentUser.getEntreprise())
                .nom(request.getNom().trim())
                .description(request.getDescription() != null ? request.getDescription().trim() : null)
                .etapes(serializeEtapes(etapes))
                .build();

        WorkflowModele saved = workflowModeleRepository.save(modele);
        log.info("Nouveau modèle de workflow créé : ID={}, Nom='{}'", saved.getId(), saved.getNom());
        journalAuditService.logUserAction(currentUser, null, null, "WORKFLOW_MODELE_CREE", "WORKFLOW_MODELE",
                saved.getId(), saved.getNom());
        return toResponse(saved);
    }

    /**
     * Met à jour un modèle existant en base de données (réservé à l'Admin).
     */
    @Transactional
    public WorkflowModeleDto.Response update(Utilisateur currentUser, Long id,
                                             WorkflowModeleDto.Request request) {
        verifyAdminAccess(currentUser);
        Long entrepriseId = currentUser.getEntreprise().getId();

        WorkflowModele modele = workflowModeleRepository
                .findByIdAndEntrepriseId(id, entrepriseId)
                .orElseThrow(() -> new IllegalArgumentException("Modèle de workflow introuvable (ID: " + id + ")."));

        if (request.getNom() != null && !request.getNom().trim().isEmpty()) {
            modele.setNom(request.getNom().trim());
        }
        if (request.getDescription() != null) {
            modele.setDescription(request.getDescription().trim());
        }
        if (request.getEtapes() != null) {
            modele.setEtapes(serializeEtapes(request.getEtapes()));
        }

        WorkflowModele updated = workflowModeleRepository.save(modele);
        log.info("Modèle de workflow mis à jour : ID={}", updated.getId());
        journalAuditService.logUserAction(currentUser, null, null, "WORKFLOW_MODELE_MODIFIE", "WORKFLOW_MODELE",
                updated.getId(), updated.getNom());
        return toResponse(updated);
    }

    /**
     * Supprime un modèle de workflow (réservé à l'Admin).
     */
    @Transactional
    public void delete(Utilisateur currentUser, Long id) {
        verifyAdminAccess(currentUser);
        Long entrepriseId = currentUser.getEntreprise().getId();

        WorkflowModele modele = workflowModeleRepository
                .findByIdAndEntrepriseId(id, entrepriseId)
                .orElseThrow(() -> new IllegalArgumentException("Modèle de workflow introuvable (ID: " + id + ")."));

        if (workflowInstanceRepository.countByModeleId(id) > 0) {
            modele.setArchive(true);
            workflowModeleRepository.save(modele);
            journalAuditService.logUserAction(currentUser, null, null, "WORKFLOW_MODELE_ARCHIVE", "WORKFLOW_MODELE", id, modele.getNom());
            return;
        }
        workflowModeleRepository.delete(modele);
        journalAuditService.logUserAction(currentUser, null, null, "WORKFLOW_MODELE_SUPPRIME", "WORKFLOW_MODELE", id, modele.getNom());
    }

    @Transactional
    public WorkflowModeleDto.Response archive(Utilisateur user, Long id, boolean archived) {
        verifyAdminAccess(user);
        WorkflowModele modele = workflowModeleRepository.findByIdAndEntrepriseId(id, user.getEntreprise().getId())
                .orElseThrow(() -> new IllegalArgumentException("Modèle de workflow introuvable."));
        modele.setArchive(archived);
        WorkflowModele saved = workflowModeleRepository.save(modele);
        journalAuditService.logUserAction(user, null, null, archived ? "WORKFLOW_MODELE_ARCHIVE" : "WORKFLOW_MODELE_REACTIVE", "WORKFLOW_MODELE", id, modele.getNom());
        return toResponse(saved);
    }

    /**
     * Applique un modèle de workflow à un volet de projet.
     * Copie les étapes du modèle dans le volet cible en BDD.
     */
    @Transactional
    public void applyToVolet(Utilisateur currentUser, Long modeleId, Long voletId, boolean confirmReplacement) {
        verifyEnterpriseAccess(currentUser);
        Long entrepriseId = currentUser.getEntreprise().getId();

        WorkflowModele modele = workflowModeleRepository
                .findByIdAndEntrepriseId(modeleId, entrepriseId)
                .orElseThrow(() -> new IllegalArgumentException("Modèle de workflow introuvable."));

        Volet volet = voletRepository.findById(voletId)
                .orElseThrow(() -> new IllegalArgumentException("Volet introuvable."));

        if (!volet.getProjet().getEntreprise().getId().equals(entrepriseId)) {
            throw new SecurityException("Accès non autorisé à ce volet de projet.");
        }
        if (!"ACTIF".equalsIgnoreCase(volet.getStatut())) throw new IllegalStateException("Ce volet est fermé et son workflow est en lecture seule.");
        if ("ARCHIVE".equalsIgnoreCase(volet.getProjet().getStatut()) || "CLOTURE".equalsIgnoreCase(volet.getProjet().getStatut()) || "TERMINE".equalsIgnoreCase(volet.getProjet().getStatut())) throw new IllegalStateException("Ce projet est clôturé; son workflow est en lecture seule.");
        if (currentUser.getProfil() != null && "MANAGER".equalsIgnoreCase(currentUser.getProfil())
                && (volet.getProjet().getManagers() == null || volet.getProjet().getManagers().stream().noneMatch(m -> m.getId().equals(currentUser.getId())))) {
            throw new SecurityException("Vous devez être assigné à ce projet pour gérer son workflow.");
        }
        if (Boolean.TRUE.equals(modele.getArchive())) throw new IllegalStateException("Ce modèle est archivé et ne peut plus être appliqué.");

        WorkflowInstance active = workflowInstanceRepository.findByVoletIdAndStatut(voletId, "ACTIF").orElse(null);
        if (active != null) {
            List<WorkflowEtape> existingSteps = workflowEtapeRepository.findByWorkflowInstanceIdOrderByOrdreAsc(active.getId());
            boolean crossed = existingSteps.stream().anyMatch(this::isCrossed);
            if (crossed) throw new IllegalStateException("Le workflow ne peut pas être remplacé : au moins une étape a déjà été franchie. Modifiez uniquement les étapes à venir ou clôturez ce workflow pour en démarrer un nouveau.");
            if (!confirmReplacement) throw new IllegalStateException("Le workflow actuel sera remplacé. Confirmez explicitement cette action.");
            active.setStatut("CLOTURE"); active.setActiveVoletId(null); active.setClosedAt(java.time.LocalDateTime.now());
            // Libérer la valeur unique active_volet_id avant l'insertion du nouveau workflow.
            workflowInstanceRepository.saveAndFlush(active);
            journalAuditService.logUserAction(currentUser, volet.getProjet().getId(), voletId, "WORKFLOW_REMPLACE", "WORKFLOW_INSTANCE", active.getId(), active.getNom());
        }

        List<WorkflowModeleDto.EtapeModele> etapesModele = parseEtapes(modele.getEtapes());
        WorkflowInstance instance = workflowInstanceRepository.save(WorkflowInstance.builder()
                .volet(volet).modeleId(modele.getId()).nom(modele.getNom()).statut("ACTIF")
                .activeVoletId(voletId).createdBy(currentUser).build());
        for (int i = 0; i < etapesModele.size(); i++) {
            WorkflowModeleDto.EtapeModele em = etapesModele.get(i);
            String assignedRole = em.getRoleAutorise() != null ? em.getRoleAutorise().trim().toUpperCase() : "ENTREPRISE";
            if ("PARTENAIRE".equalsIgnoreCase(volet.getType()) && "CLIENT".equals(assignedRole)) assignedRole = "PARTENAIRE";
            else if ("CLIENT".equalsIgnoreCase(volet.getType()) && "PARTENAIRE".equals(assignedRole)) assignedRole = "CLIENT";
            WorkflowEtape etape = WorkflowEtape.builder()
                    .volet(volet)
                    .workflowInstance(instance)
                    .ordre(i + 1)
                    .nom(em.getNom() != null ? em.getNom() : ("Étape " + (i + 1)))
                    .description(em.getDescription())
                    .roleAutorise(assignedRole)
                    .actionsPossibles(em.getActionsPossibles() != null ? em.getActionsPossibles() : "APPROUVER,REJETER,DEMANDER_MODIFICATION,ROUVRIR")
                    .statut(i == 0 ? activeStatusForRole(assignedRole) : "A_VENIR")
                    .build();
            workflowEtapeRepository.save(etape);
        }


        log.info("Modèle '{}' (ID={}) appliqué avec succès au volet ID={} par {}",
                modele.getNom(), modeleId, voletId, currentUser.getEmail());
        journalAuditService.logUserAction(currentUser, volet.getProjet().getId(), voletId, "WORKFLOW_APPLIQUE",
                "WORKFLOW_MODELE", modele.getId(), modele.getNom());
    }

    @Transactional(readOnly = true)
    public List<java.util.Map<String, Object>> history(Utilisateur user, Long voletId) {
        Volet volet = requireManageableVolet(user, voletId);
        return workflowInstanceRepository.findByVoletIdOrderByCreatedAtDesc(volet.getId()).stream().map(w -> {
            List<java.util.Map<String, Object>> steps = workflowEtapeRepository.findByWorkflowInstanceIdOrderByOrdreAsc(w.getId()).stream().map(e -> {
                java.util.Map<String, Object> m = new java.util.LinkedHashMap<>();
                m.put("id", e.getId()); m.put("ordre", e.getOrdre()); m.put("nom", e.getNom());
                m.put("description", e.getDescription());
                m.put("roleAutorise", e.getRoleAutorise()); m.put("actionsPossibles", e.getActionsPossibles());
                m.put("conditionsPassage", e.getConditionsPassage()); m.put("statut", e.getStatut());
                m.put("decisionParNom", e.getDecisionPar() == null ? null : (e.getDecisionPar().getPrenom() + " " + e.getDecisionPar().getNom()).trim());
                return m;
            }).toList();
            java.util.Map<String, Object> m = new java.util.LinkedHashMap<>();
            m.put("id", w.getId()); m.put("nom", w.getNom()); m.put("modeleId", w.getModeleId());
            m.put("statut", w.getStatut()); m.put("createdAt", w.getCreatedAt()); m.put("closedAt", w.getClosedAt()); m.put("etapes", steps);
            return m;
        }).toList();
    }

    @Transactional
    public void createEmpty(Utilisateur user, Long voletId) {
        Volet volet = requireManageableVolet(user, voletId);
        if (workflowInstanceRepository.findByVoletIdAndStatut(voletId, "ACTIF").isPresent())
            throw new IllegalStateException("Ce volet a déjà un workflow actif.");
        WorkflowInstance instance = workflowInstanceRepository.save(WorkflowInstance.builder()
                .volet(volet).nom("Workflow personnalisé").statut("ACTIF").activeVoletId(voletId).createdBy(user).build());
        journalAuditService.logUserAction(user, volet.getProjet().getId(), voletId, "WORKFLOW_CREE_VIDE", "WORKFLOW_INSTANCE", instance.getId(), instance.getNom());
    }

    @Transactional
    public void close(Utilisateur user, Long voletId) {
        Volet volet = requireManageableVolet(user, voletId);
        WorkflowInstance active = workflowInstanceRepository.findByVoletIdAndStatut(voletId, "ACTIF")
                .orElseThrow(() -> new IllegalStateException("Aucun workflow actif sur ce volet."));
        active.setStatut("CLOTURE"); active.setActiveVoletId(null); active.setClosedAt(java.time.LocalDateTime.now());
        workflowInstanceRepository.save(active);
        journalAuditService.logUserAction(user, volet.getProjet().getId(), voletId, "WORKFLOW_CLOTURE", "WORKFLOW_INSTANCE", active.getId(), active.getNom());
    }

    @Transactional
    public java.util.Map<String, Object> addStep(Utilisateur user, Long voletId, WorkflowModeleDto.EtapeModele input) {
        Volet volet = requireManageableVolet(user, voletId);
        WorkflowInstance active = workflowInstanceRepository.findByVoletIdAndStatut(voletId, "ACTIF")
                .orElseThrow(() -> new IllegalStateException("Créez ou appliquez d’abord un workflow à ce volet."));
        List<WorkflowEtape> currentSteps = workflowEtapeRepository.findByWorkflowInstanceIdOrderByOrdreAsc(active.getId());
        int order = currentSteps.stream().mapToInt(WorkflowEtape::getOrdre).max().orElse(0) + 1;
        boolean hasCurrentStep = currentSteps.stream().anyMatch(e -> List.of("EN_COURS", "EN_ATTENTE_VALIDATION", "EN_REVISION").contains(norm(e.getStatut())));
        String assignedRole = defaultValue(input.getRoleAutorise(), "ENTREPRISE");
        WorkflowEtape step = WorkflowEtape.builder().volet(volet).workflowInstance(active).ordre(order)
                .nom(requireStepName(input)).description(input.getDescription()).roleAutorise(assignedRole)
                .actionsPossibles(defaultValue(input.getActionsPossibles(), "APPROUVER,REJETER"))
                .statut(hasCurrentStep ? "A_VENIR" : activeStatusForRole(assignedRole)).build();
        step = workflowEtapeRepository.save(step);
        journalAuditService.logUserAction(user, volet.getProjet().getId(), voletId, "WORKFLOW_ETAPE_AJOUTEE", "WORKFLOW_ETAPE", step.getId(), step.getNom());
        return stepMap(step);
    }

    @Transactional
    public java.util.Map<String, Object> updateStep(Utilisateur user, Long voletId, Long stepId, WorkflowModeleDto.EtapeModele input) {
        Volet volet = requireManageableVolet(user, voletId);
        WorkflowInstance active = workflowInstanceRepository.findByVoletIdAndStatut(voletId, "ACTIF")
                .orElseThrow(() -> new IllegalStateException("Aucun workflow actif sur ce volet."));
        WorkflowEtape step = workflowEtapeRepository.findById(stepId).orElseThrow(() -> new IllegalArgumentException("Étape introuvable."));
        if (step.getWorkflowInstance() == null || !step.getWorkflowInstance().getId().equals(active.getId())) throw new SecurityException("Cette étape n’appartient pas au workflow actif de ce volet.");
        if (isCrossed(step)) throw new IllegalStateException("Une étape déjà franchie ne peut plus être modifiée.");
        if (input.getOrdre() != null && workflowEtapeRepository.findByWorkflowInstanceIdOrderByOrdreAsc(active.getId()).stream().anyMatch(e -> "EN_ATTENTE_VALIDATION".equals(norm(e.getStatut()))))
            throw new IllegalStateException("Le réordonnancement est indisponible pendant qu'une étape attend une validation.");
        step.setNom(requireStepName(input)); step.setDescription(input.getDescription()); step.setRoleAutorise(defaultValue(input.getRoleAutorise(), step.getRoleAutorise()));
        step.setActionsPossibles(defaultValue(input.getActionsPossibles(), step.getActionsPossibles()));
        if (List.of("EN_COURS", "EN_ATTENTE_VALIDATION").contains(norm(step.getStatut()))) {
            step.setStatut(activeStatusForRole(step.getRoleAutorise()));
        }
        if (input.getOrdre() != null) reorderPendingSteps(active, step, input.getOrdre());
        step = workflowEtapeRepository.save(step);
        journalAuditService.logUserAction(user, volet.getProjet().getId(), voletId, "WORKFLOW_ETAPE_MODIFIEE", "WORKFLOW_ETAPE", step.getId(), step.getNom());
        return stepMap(step);
    }

    @Transactional
    public void deleteStep(Utilisateur user, Long voletId, Long stepId) {
        Volet volet = requireManageableVolet(user, voletId);
        WorkflowInstance active = workflowInstanceRepository.findByVoletIdAndStatut(voletId, "ACTIF")
                .orElseThrow(() -> new IllegalStateException("Aucun workflow actif sur ce volet."));
        WorkflowEtape step = workflowEtapeRepository.findById(stepId).orElseThrow(() -> new IllegalArgumentException("Étape introuvable."));
        if (step.getWorkflowInstance() == null || !step.getWorkflowInstance().getId().equals(active.getId())) throw new SecurityException("Cette étape n’appartient pas au workflow actif de ce volet.");
        if (isCrossed(step)) throw new IllegalStateException("Une étape déjà franchie ne peut plus être supprimée.");
        workflowEtapeRepository.delete(step);
        reorderPendingSteps(active, null, null);
        journalAuditService.logUserAction(user, volet.getProjet().getId(), voletId, "WORKFLOW_ETAPE_SUPPRIMEE", "WORKFLOW_ETAPE", stepId, step.getNom());
    }

    private Volet requireManageableVolet(Utilisateur user, Long voletId) {
        verifyEnterpriseAccess(user);
        Volet volet = voletRepository.findById(voletId).orElseThrow(() -> new IllegalArgumentException("Volet introuvable."));
        if (volet.getProjet().getEntreprise() == null || !volet.getProjet().getEntreprise().getId().equals(user.getEntreprise().getId())) throw new SecurityException("Accès non autorisé à ce volet.");
        if (!"ACTIF".equalsIgnoreCase(volet.getStatut())) throw new IllegalStateException("Ce volet est fermé et son workflow est en lecture seule.");
        String projectStatus = norm(volet.getProjet().getStatut());
        if (List.of("ARCHIVE", "CLOTURE", "TERMINE").contains(projectStatus)) throw new IllegalStateException("Ce projet est clôturé; son workflow est en lecture seule.");
        if ("MANAGER".equalsIgnoreCase(user.getProfil()) && (volet.getProjet().getManagers() == null || volet.getProjet().getManagers().stream().noneMatch(m -> m.getId().equals(user.getId())))) throw new SecurityException("Vous devez être assigné à ce projet pour gérer son workflow.");
        return volet;
    }
    private boolean isCrossed(WorkflowEtape e) { return List.of("VALIDEE", "REFUSEE", "EN_REVISION").contains(norm(e.getStatut())) || List.of("REFUSER", "DEMANDER_MODIFICATION").contains(norm(e.getDecisionAction())); }
    private String activeStatusForRole(String role) {
        String normalized = role == null ? "" : role.toUpperCase();
        return normalized.contains("CLIENT") || normalized.contains("PARTENAIRE") || normalized.contains("DOUBLE")
                ? "EN_ATTENTE_VALIDATION" : "EN_COURS";
    }
    private String norm(String s) { return s == null ? "" : s.trim().toUpperCase(); }
    private String requireStepName(WorkflowModeleDto.EtapeModele i) { if (i == null || i.getNom() == null || i.getNom().isBlank()) throw new IllegalArgumentException("Le nom de l’étape est obligatoire."); return i.getNom().trim(); }
    private String defaultValue(String value, String fallback) { return value == null || value.isBlank() ? fallback : value.trim(); }
    private java.util.Map<String,Object> stepMap(WorkflowEtape e) { java.util.Map<String,Object> m = new java.util.LinkedHashMap<>(); m.put("id", e.getId()); m.put("ordre", e.getOrdre()); m.put("nom", e.getNom()); m.put("description", e.getDescription()); m.put("roleAutorise", e.getRoleAutorise()); m.put("actionsPossibles", e.getActionsPossibles()); m.put("conditionsPassage", e.getConditionsPassage()); m.put("statut", e.getStatut()); return m; }
    private void reorderPendingSteps(WorkflowInstance active, WorkflowEtape moved, Integer requestedOrder) {
        List<WorkflowEtape> steps = workflowEtapeRepository.findByWorkflowInstanceIdOrderByOrdreAsc(active.getId());
        List<WorkflowEtape> pending = steps.stream().filter(e -> !isCrossed(e)).collect(Collectors.toCollection(ArrayList::new));
        if (moved != null && requestedOrder != null) { pending.removeIf(e -> e.getId().equals(moved.getId())); int idx = Math.max(0, Math.min(requestedOrder - 1, pending.size())); pending.add(idx, moved); }
        int order = steps.stream().filter(this::isCrossed).mapToInt(WorkflowEtape::getOrdre).max().orElse(0) + 1;
        for (WorkflowEtape e : pending) e.setOrdre(order++);
        boolean waitingCorrection = steps.stream().anyMatch(e -> List.of("REFUSER", "DEMANDER_MODIFICATION").contains(norm(e.getDecisionAction())) && !"VALIDEE".equals(norm(e.getStatut())));
        boolean waitingValidation = steps.stream().anyMatch(e -> "EN_ATTENTE_VALIDATION".equals(norm(e.getStatut())));
        for (WorkflowEtape e : pending) e.setStatut("A_VENIR");
        if (!waitingCorrection && !waitingValidation && !pending.isEmpty()) pending.get(0).setStatut(activeStatusForRole(pending.get(0).getRoleAutorise()));
        workflowEtapeRepository.saveAll(steps);
    }

}
