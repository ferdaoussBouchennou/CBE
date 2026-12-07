package com.spring.backend.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.spring.backend.dto.project.*;
import com.spring.backend.dto.workflow.WorkflowModeleDto;
import com.spring.backend.entity.*;
import com.spring.backend.repository.*;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestTemplate;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
public class ProjectService {

    // ── n8n webhook (optionnel : si vide, les notifications sont ignorées) ──
    @Value("${app.n8n.webhook-url:}")
    private String n8nWebhookUrl;

    private final ProjetRepository projetRepository;
    private final VoletRepository voletRepository;
    private final WorkflowEtapeRepository workflowEtapeRepository;
    private final WorkflowInstanceRepository workflowInstanceRepository;
    private final UtilisateurRepository utilisateurRepository;
    private final TacheRepository tacheRepository;
    private final MessageRepository messageRepository;
    private final EchangeEvenementRepository echangeEvenementRepository;
    private final PasswordEncoder passwordEncoder;
    private final JournalAuditService journalAuditService;
    private final WorkflowModeleRepository workflowModeleRepository;
    private final ObjectMapper objectMapper;
    private final DossierClotureRepository dossierClotureRepository;

    @Transactional
    public ProjectResponseDto replacePartner(Long projectId, Long voletId, PartnerChangeRequest request, Utilisateur user) {
        Volet old = validatePartnerChange(projectId, voletId, request, user);
        if (isProjectStarted(old)) throw new IllegalStateException("Le projet a démarré : le changement de partenaire nécessite un nouveau workflow");
        return completePartnerChange(old, request, user, false);
    }

    @Transactional
    public ProjectResponseDto changePartnerWorkflow(Long projectId, Long voletId, PartnerChangeRequest request, Utilisateur user) {
        Volet old = validatePartnerChange(projectId, voletId, request, user);
        if (!isProjectStarted(old)) throw new IllegalStateException("Le projet n'a pas démarré : utilisez le remplacement simple.");
        if ((request.getWorkflow() == null || request.getWorkflow().isEmpty()) && request.getWorkflowModeleId() == null)
            throw new IllegalArgumentException("Un nouveau workflow est obligatoire.");
        if (!Set.of("REAFFECTER", "ANNULER").contains(Objects.toString(request.getRepriseTaches(), "").toUpperCase(Locale.ROOT)))
            throw new IllegalArgumentException("Choisissez de réaffecter ou d'annuler les tâches ouvertes.");
        return completePartnerChange(old, request, user, true);
    }

    private Volet validatePartnerChange(Long projectId, Long voletId, PartnerChangeRequest request, Utilisateur user) {
        if (request == null || request.getMotif() == null || request.getMotif().trim().length() < 20)
            throw new IllegalArgumentException("Le motif doit contenir au moins 20 caractères.");
        if (user == null || !"ENTREPRISE".equalsIgnoreCase(user.getRole()) || !("ADMIN".equalsIgnoreCase(user.getProfil()) || "MANAGER".equalsIgnoreCase(user.getProfil())))
            throw new SecurityException("Seuls un administrateur ou un manager assigné peuvent changer le partenaire.");
        Projet project = projetRepository.findByIdAndEntrepriseId(projectId, user.getEntreprise().getId())
                .orElseThrow(() -> new IllegalArgumentException("Projet introuvable."));
        if ("MANAGER".equalsIgnoreCase(user.getProfil()) && !project.hasManager(user.getId())) throw new SecurityException("Ce projet ne vous est pas assigné.");
        if (Set.of("CLOTURE", "TERMINE", "ARCHIVE").contains(Objects.toString(project.getStatut(), "").toUpperCase(Locale.ROOT)))
            throw new IllegalStateException("Un projet clôturé ne peut pas changer de partenaire.");
        Volet old = voletRepository.findById(voletId).filter(v -> projectId.equals(v.getProjet().getId()) && "PARTENAIRE".equalsIgnoreCase(v.getType()) && "ACTIF".equalsIgnoreCase(v.getStatut()))
                .orElseThrow(() -> new IllegalArgumentException("Volet partenaire actif introuvable."));
        Utilisateur next = utilisateurRepository.findByIdAndEntrepriseIdAndRole(request.getNouveauPartenaireId(), user.getEntreprise().getId(), "PARTENAIRE")
                .orElseThrow(() -> new IllegalArgumentException("Partenaire introuvable dans votre entreprise."));
        if (!Boolean.TRUE.equals(next.getActif())) throw new IllegalArgumentException("Le partenaire doit être actif.");
        if (next.getId().equals(old.getPartenaire().getId()) || voletRepository.findAllByProjetIdAndType(projectId, "PARTENAIRE").stream()
                .anyMatch(existing -> existing.getPartenaire() != null && next.getId().equals(existing.getPartenaire().getId())))
            throw new DuplicatePartnerAssociationException("Ce partenaire est déjà associé à ce projet.");
        return old;
    }

    private boolean isProjectStarted(Volet volet) {
        return !"PLANIFIE".equalsIgnoreCase(volet.getProjet().getStatut())
                || workflowEtapeRepository.findByVoletIdOrderByOrdreAsc(volet.getId()).stream().anyMatch(e -> "VALIDEE".equalsIgnoreCase(e.getStatut()))
                || tacheRepository.findByVoletIdOrderByCreatedAtDesc(volet.getId()).stream().anyMatch(t -> "TERMINEE".equalsIgnoreCase(t.getStatut()));
    }

    private ProjectResponseDto completePartnerChange(Volet old, PartnerChangeRequest request, Utilisateur user, boolean started) {
        Projet project = old.getProjet();
        Utilisateur partner = utilisateurRepository.findById(request.getNouveauPartenaireId()).orElseThrow();
        old.setStatut("FERME"); old.setClosedAt(LocalDateTime.now()); old.setPartenaireActifId(null);
        workflowInstanceRepository.findByVoletIdAndStatut(old.getId(), "ACTIF").ifPresent(w -> { w.setStatut("FERME"); workflowInstanceRepository.save(w); });
        if (started && "ANNULER".equalsIgnoreCase(request.getRepriseTaches())) {
            tacheRepository.findByVoletIdOrderByCreatedAtDesc(old.getId()).stream().filter(t -> !"TERMINEE".equalsIgnoreCase(t.getStatut())).forEach(t -> { t.setStatut("ANNULEE"); tacheRepository.save(t); });
        }
        Volet next = Volet.builder().projet(project).type("PARTENAIRE").partenaire(partner).partenaireActifId(partner.getId()).statut("ACTIF").build();
        WorkflowModele model = request.getWorkflowModeleId() == null ? null : findActiveModel(request.getWorkflowModeleId(), user.getEntreprise().getId());
        List<StepDto> steps = request.getWorkflow();
        if ((steps == null || steps.isEmpty()) && model != null) steps = stepsFromModel(model, "PARTENAIRE");
        if (steps == null || steps.isEmpty()) steps = List.of(StepDto.builder().nom("Brief technique").roleAutorise("ENTREPRISE").build(), StepDto.builder().nom("Livraison").roleAutorise("ENTREPRISE").build(), StepDto.builder().nom("Approbation").roleAutorise("PARTENAIRE").build());
        for (int i = 0; i < steps.size(); i++) {
            StepDto s = steps.get(i); next.addEtape(WorkflowEtape.builder().ordre(i + 1).nom(s.getNom()).roleAutorise(normalizeRole(s.getValidateur(), s.getRoleAutorise(), "ENTREPRISE")).actionsPossibles(Objects.toString(s.getActionsPossibles(), "APPROUVER,REJETER")).statut(i == 0 ? "EN_COURS" : "A_VENIR").build());
        }
        project.addVolet(next); voletRepository.save(next);
        List<WorkflowEtape> savedSteps = workflowEtapeRepository.findByVoletIdOrderByOrdreAsc(next.getId());
        WorkflowInstance instance = workflowInstanceRepository.save(WorkflowInstance.builder().volet(next).modeleId(model == null ? null : model.getId()).nom(model == null ? "Workflow du changement de partenaire" : model.getNom()).statut("ACTIF").activeVoletId(next.getId()).createdBy(user).build());
        savedSteps.forEach(s -> s.setWorkflowInstance(instance)); workflowEtapeRepository.saveAll(savedSteps);
        if (started && "REAFFECTER".equalsIgnoreCase(request.getRepriseTaches())) tacheRepository.findByVoletIdOrderByCreatedAtDesc(old.getId()).stream().filter(t -> !"TERMINEE".equalsIgnoreCase(t.getStatut())).forEach(t -> { t.setVolet(next); t.setResponsable(partner); tacheRepository.save(t); });
        journalAuditService.logUserAction(user, project.getId(), old.getId(), started ? "CHANGEMENT_PARTENAIRE" : "PARTENAIRE_REMPLACE", "VOLET", next.getId(), request.getMotif().trim());
        Map<String, String> partnerNotice = new LinkedHashMap<>();
        partnerNotice.put("projectId", String.valueOf(project.getId())); partnerNotice.put("projectName", project.getNom());
        partnerNotice.put("oldPartnerEmail", old.getPartenaire().getEmail()); partnerNotice.put("newPartnerEmail", partner.getEmail());
        partnerNotice.put("reason", request.getMotif().trim()); partnerNotice.put("workflowChange", Boolean.toString(started));
        notifyN8n("partner-changed", partnerNotice);
        return getProjectById(project.getId(), user);
    }

    private static final DateTimeFormatter DISPLAY_DATE_FORMAT = DateTimeFormatter.ofPattern("dd MMMM yyyy",
            Locale.FRENCH);

    /** Statuts autorisés pour une tâche. */
    private static final Set<String> TASK_STATUTS = Set.of(
            "A_FAIRE", "EN_COURS", "EN_ATTENTE_VALIDATION", "TERMINEE");

    /** Priorités autorisées pour une tâche. */
    private static final Set<String> TASK_PRIORITES = Set.of("BASSE", "NORMALE", "HAUTE");

    /**
     * Crée un nouveau projet avec ses volets (Client et Partenaires) et ses étapes
     * de workflow.
     */
    @Transactional
    public ProjectResponseDto createProject(ProjectCreateRequest request, Utilisateur currentUser) {
        if (!"ENTREPRISE".equalsIgnoreCase(currentUser.getRole())) {
            throw new SecurityException(
                    "Seuls les collaborateurs de l'entreprise (Admin ou Manager) peuvent créer un projet.");
        }

        Entreprise entreprise = currentUser.getEntreprise();
        if (entreprise == null) {
            throw new IllegalArgumentException("Entreprise introuvable pour l'utilisateur courant.");
        }

        // 1. Validation du Client
        Utilisateur client = utilisateurRepository.findByIdAndEntrepriseIdAndRole(
                request.getClientId(), entreprise.getId(), "CLIENT")
                .orElseThrow(() -> new IllegalArgumentException(
                        "Client introuvable ou n'appartient pas à votre entreprise."));

        // 2. Validation des managers (facultatifs pour l'administrateur).
        LinkedHashSet<Long> managerIds = new LinkedHashSet<>();
        if (request.getManagerIds() != null) {
            for (Long id : request.getManagerIds()) {
                if (id == null || !managerIds.add(id)) {
                    throw new IllegalArgumentException("Un manager ne peut être assigné qu'une seule fois au projet.");
                }
            }
        }
        if (request.getManagerId() != null && !managerIds.add(request.getManagerId())) {
            throw new IllegalArgumentException("Un manager ne peut être assigné qu'une seule fois au projet.");
        }
        if ("MANAGER".equalsIgnoreCase(currentUser.getProfil())) {
            if (managerIds.stream().anyMatch(id -> !id.equals(currentUser.getId()))) {
                throw new SecurityException("Un manager ne peut assigner que son propre compte au projet.");
            }
            managerIds.add(currentUser.getId());
        }
        if (managerIds.isEmpty()) {
            throw new IllegalArgumentException("Sélectionnez au moins un manager pour créer le projet.");
        }

        List<Utilisateur> managers = new ArrayList<>();
        for (Long id : managerIds) {
            Utilisateur assigned = utilisateurRepository.findByIdAndEntrepriseIdAndProfil(id, entreprise.getId(), "MANAGER")
                    .orElseThrow(() -> new IllegalArgumentException("Manager introuvable ou rattaché à une autre entreprise."));
            if (!Boolean.TRUE.equals(assigned.getActif())) throw new IllegalArgumentException("Un manager désactivé ne peut pas être assigné à un nouveau projet.");
            managers.add(assigned);
        }

        String code = resolveUniqueProjectCode(entreprise.getId(), request.getCode());

        // 4. Dates
        LocalDate dateDebut = request.getDateDebut() != null ? request.getDateDebut() : LocalDate.now();
        LocalDate dateFin = request.getDateFin() != null ? request.getDateFin() : request.getDateEcheance();

        // 5. Instanciation du Projet
        Projet projet = Projet.builder()
                .entreprise(entreprise)
                .manager(managers.isEmpty() ? null : managers.get(0))
                .managers(managers)
                .client(client)
                .nom(request.getNom().trim())
                .code(code)
                .description(request.getDescription())
                .statut(normalizeProjectStatut(request.getStatut()))
                .dateDebut(dateDebut)
                .dateFin(dateFin)
                .createdBy(currentUser)
                .build();

        // 6. Volet CLIENT (Obligatoire, RG-01)
        Volet voletClient = Volet.builder()
                .type("CLIENT")
                .statut("ACTIF")
                .build();

        WorkflowModele clientWorkflowModel = findActiveModel(request.getClientWorkflowModeleId(), entreprise.getId());
        List<StepDto> clientStepsInput = clientWorkflowModel != null
                ? stepsFromModel(clientWorkflowModel, "CLIENT") : request.getClientWorkflow();
        if (clientStepsInput != null && !clientStepsInput.isEmpty()) {
            for (int i = 0; i < clientStepsInput.size(); i++) {
                StepDto stepDto = clientStepsInput.get(i);
                int order = i + 1;
                String role = normalizeRole(stepDto.getValidateur(), stepDto.getRoleAutorise(), "ENTREPRISE");
                WorkflowEtape etape = WorkflowEtape.builder()
                        .ordre(order)
                        .nom(stepDto.getNom() != null ? stepDto.getNom().trim() : "Étape " + order)
                        .description(stepDescription(stepDto, request.getClientWorkflow(), i))
                        .roleAutorise(role)
                        .actionsPossibles(stepDto.getActionsPossibles() != null ? stepDto.getActionsPossibles()
                                : "APPROUVER,REJETER")
                        .statut(i == 0 ? activeStatusForRole(role) : "A_VENIR")
                        .build();
                voletClient.addEtape(etape);
            }
        } else {
            String[] defaultClientSujets = { "Cadrage", "Validation des livrables", "Recette",
                    "Clôture et recette finale" };
            String[] defaultClientRoles = { "ENTREPRISE", "CLIENT", "CLIENT", "CLIENT" };
            for (int i = 0; i < defaultClientSujets.length; i++) {
                int order = i + 1;
                WorkflowEtape etape = WorkflowEtape.builder()
                        .ordre(order)
                        .nom(defaultClientSujets[i])
                        .roleAutorise(defaultClientRoles[i])
                        .actionsPossibles("APPROUVER,REJETER,DEMANDER_MODIFICATION,ROUVRIR")
                        .statut(i == 0 ? activeStatusForRole(defaultClientRoles[i]) : "A_VENIR")
                        .build();
                voletClient.addEtape(etape);
            }
        }
        projet.addVolet(voletClient);

        // 7. Volets PARTENAIRE (Optionnels)
        if (request.getPartnerIds() != null && !request.getPartnerIds().isEmpty()) {
            Set<Long> partnerIds = new HashSet<>();
            for (Long partnerId : request.getPartnerIds()) {
                if (partnerId == null || !partnerIds.add(partnerId)) {
                    throw new DuplicatePartnerAssociationException("Un partenaire ne peut être associé qu'une seule fois au projet.");
                }
                Utilisateur partner = utilisateurRepository.findByIdAndEntrepriseIdAndRole(
                        partnerId, entreprise.getId(), "PARTENAIRE")
                        .orElseThrow(() -> new IllegalArgumentException("Partenaire introuvable ou rattaché à une autre entreprise."));
                if (!Boolean.TRUE.equals(partner.getActif())) {
                    throw new IllegalArgumentException("Un partenaire désactivé ne peut pas être associé à un nouveau projet.");
                }

                    Volet voletPartenaire = Volet.builder()
                            .type("PARTENAIRE")
                            .partenaire(partner)
                            .partenaireActifId(partner.getId())
                            .statut("ACTIF")
                            .build();

                    Long partnerModelId = request.getPartnerWorkflowModeleIds() == null ? null : request.getPartnerWorkflowModeleIds().get(partnerId);
                    WorkflowModele partnerWorkflowModel = findActiveModel(partnerModelId, entreprise.getId());
                    List<StepDto> partnerStepsInput = partnerWorkflowModel != null
                            ? stepsFromModel(partnerWorkflowModel, "PARTENAIRE")
                            : request.getPartnerWorkflows() != null
                            ? request.getPartnerWorkflows().get(partnerId)
                            : null;

                    if (partnerStepsInput != null && !partnerStepsInput.isEmpty()) {
                        for (int i = 0; i < partnerStepsInput.size(); i++) {
                            StepDto stepDto = partnerStepsInput.get(i);
                            int order = i + 1;
                            String role = normalizeRole(stepDto.getValidateur(), stepDto.getRoleAutorise(),
                                    "ENTREPRISE");
                            WorkflowEtape etape = WorkflowEtape.builder()
                                    .ordre(order)
                                    .nom(stepDto.getNom() != null ? stepDto.getNom().trim() : "Étape " + order)
                                    .description(stepDescription(stepDto, request.getPartnerWorkflows() == null
                                            ? null : request.getPartnerWorkflows().get(partnerId), i))
                                    .roleAutorise(role)
                                    .actionsPossibles(
                                            stepDto.getActionsPossibles() != null ? stepDto.getActionsPossibles()
                                                    : "APPROUVER,REJETER")
                                    .statut(i == 0 ? activeStatusForRole(role) : "A_VENIR")
                                    .build();
                            voletPartenaire.addEtape(etape);
                        }
                    } else {
                        String[] defaultPartnerSujets = { "Brief technique", "Livraison", "Approbation" };
                        String[] defaultPartnerRoles = { "ENTREPRISE", "ENTREPRISE", "PARTENAIRE" };
                        for (int i = 0; i < defaultPartnerSujets.length; i++) {
                            int order = i + 1;
                            WorkflowEtape etape = WorkflowEtape.builder()
                                    .ordre(order)
                                    .nom(defaultPartnerSujets[i])
                                    .roleAutorise(defaultPartnerRoles[i])
                                    .actionsPossibles("APPROUVER,REJETER,DEMANDER_MODIFICATION,ROUVRIR")
                                    .statut(i == 0 ? activeStatusForRole(defaultPartnerRoles[i]) : "A_VENIR")
                                    .build();
                            voletPartenaire.addEtape(etape);
                        }
                    }
                    projet.addVolet(voletPartenaire);
            }
        }

        // 8. Sauvegarde en cascade
        Projet saved = projetRepository.save(projet);
        for (Volet savedVolet : saved.getVolets()) {
            List<WorkflowEtape> savedSteps = workflowEtapeRepository.findByVoletIdOrderByOrdreAsc(savedVolet.getId());
            if (!savedSteps.isEmpty() && savedSteps.stream().allMatch(step -> step.getWorkflowInstance() == null)) {
                Long appliedModelId = "CLIENT".equalsIgnoreCase(savedVolet.getType()) ? request.getClientWorkflowModeleId()
                        : request.getPartnerWorkflowModeleIds() == null || savedVolet.getPartenaire() == null ? null
                        : request.getPartnerWorkflowModeleIds().get(savedVolet.getPartenaire().getId());
                WorkflowModele appliedModel = findActiveModel(appliedModelId, entreprise.getId());
                WorkflowInstance instance = workflowInstanceRepository.save(WorkflowInstance.builder()
                        .volet(savedVolet).modeleId(appliedModel == null ? null : appliedModel.getId())
                        .nom(appliedModel == null ? "Workflow initial" : appliedModel.getNom()).statut("ACTIF")
                        .activeVoletId(savedVolet.getId()).createdBy(currentUser).build());
                savedSteps.forEach(step -> step.setWorkflowInstance(instance));
                workflowEtapeRepository.saveAll(savedSteps);
            }
        }
        seedSujetCreationEvents(saved, currentUser);
        log.info("Projet créé avec succès: ID={}, Code={}", saved.getId(), saved.getCode());
        journalAuditService.logUserAction(currentUser, saved.getId(), null, "PROJET_CREE", "PROJET",
                saved.getId(), saved.getNom());

        // ── Notification n8n : email de bienvenue au client & partenaires ──
        try {
            List<Map<String, String>> managersInfo = saved.getManagers().stream()
                    .map(m -> Map.of(
                            "email",  m.getEmail(),
                            "prenom", m.getPrenom() != null ? m.getPrenom() : "",
                            "nom",    m.getNom() != null ? m.getNom() : ""
                    ))
                    .collect(Collectors.toList());

            List<Map<String, String>> partnersInfo = saved.getVolets().stream()
                    .filter(v -> "PARTENAIRE".equalsIgnoreCase(v.getType()) && v.getPartenaire() != null)
                    .map(v -> Map.of(
                            "email",  v.getPartenaire().getEmail(),
                            "prenom", v.getPartenaire().getPrenom() != null ? v.getPartenaire().getPrenom() : "",
                            "nom",    v.getPartenaire().getNom() != null ? v.getPartenaire().getNom() : ""
                    ))
                    .collect(Collectors.toList());

            Map<String, Object> payload = new LinkedHashMap<>();
            payload.put("projetId",     saved.getId());
            payload.put("projetNom",    saved.getNom());
            payload.put("projetCode",   saved.getCode() != null ? saved.getCode() : "");
            payload.put("clientEmail",  saved.getClient().getEmail());
            payload.put("clientPrenom", saved.getClient().getPrenom() != null ? saved.getClient().getPrenom() : "");
            payload.put("clientNom",    saved.getClient().getNom() != null ? saved.getClient().getNom() : "");
            payload.put("frontendUrl",  "http://localhost:5173");
            payload.put("managers",     managersInfo);
            payload.put("partners",     partnersInfo);

            notifyN8n("project-created", payload);
        } catch (Exception ex) {
            log.warn("[n8n] Notification project-created ignorée : {}", ex.getMessage());
        }
        // ─────────────────────────────────────────────────────────────────────

        return mapToDto(saved, currentUser);
    }

    private WorkflowModele findActiveModel(Long modeleId, Long entrepriseId) {
        if (modeleId == null) return null;
        WorkflowModele model = workflowModeleRepository.findByIdAndEntrepriseId(modeleId, entrepriseId)
                .orElseThrow(() -> new IllegalArgumentException("Modèle de workflow introuvable ou rattaché à une autre entreprise."));
        if (Boolean.TRUE.equals(model.getArchive())) throw new IllegalArgumentException("Un modèle archivé ne peut pas être appliqué.");
        return model;
    }

    private String stepDescription(StepDto step, List<StepDto> submittedSteps, int index) {
        if (submittedSteps != null && index < submittedSteps.size()) {
            String description = submittedSteps.get(index).getDescription();
            if (description != null) {
                return description.isBlank() ? null : description.trim();
            }
        }
        return step.getDescription();
    }

    private List<StepDto> stepsFromModel(WorkflowModele model, String voletType) {
        try {
            List<WorkflowModeleDto.EtapeModele> modelSteps = objectMapper.readValue(model.getEtapes(), new TypeReference<List<WorkflowModeleDto.EtapeModele>>() {});
            List<StepDto> result = new ArrayList<>();
            for (WorkflowModeleDto.EtapeModele source : modelSteps) {
                String role = source.getRoleAutorise() == null ? "ENTREPRISE" : source.getRoleAutorise().trim().toUpperCase();
                if ("PARTENAIRE".equals(voletType) && "CLIENT".equals(role)) role = "PARTENAIRE";
                else if ("CLIENT".equals(voletType) && "PARTENAIRE".equals(role)) role = "CLIENT";
                result.add(StepDto.builder().nom(source.getNom()).description(source.getDescription())
                        .validateur(role).roleAutorise(role).actionsPossibles(source.getActionsPossibles())
                        .build());
            }
            return result;
        } catch (Exception ex) {
            throw new IllegalArgumentException("Les étapes de ce modèle sont illisibles.");
        }
    }

    /**
     * Récupère la liste de tous les projets accessibles par l'utilisateur connecté.
     */
    @Transactional(readOnly = true)
    public List<ProjectResponseDto> getAllProjects(Utilisateur currentUser) {
        List<Projet> list;
        String role = currentUser.getRole() != null ? currentUser.getRole().toUpperCase() : "ENTREPRISE";

        if ("CLIENT".equals(role)) {
            list = currentUser.getEntreprise() == null ? Collections.emptyList()
                    : projetRepository.findActiveClientProjects(currentUser.getId(), currentUser.getEntreprise().getId());
        } else if ("PARTENAIRE".equals(role)) {
            list = currentUser.getEntreprise() == null ? Collections.emptyList()
                    : projetRepository.findActivePartnerProjects(currentUser.getId(), currentUser.getEntreprise().getId());
        } else {
            // Entreprise (Admin ou Manager)
            Long entrepriseId = currentUser.getEntreprise() != null ? currentUser.getEntreprise().getId() : null;
            if (entrepriseId == null)
                return Collections.emptyList();
            if ("MANAGER".equalsIgnoreCase(currentUser.getProfil())) {
                list = projetRepository.findByManagerIdOrderByCreatedAtDesc(currentUser.getId());
            } else {
                list = projetRepository.findByEntrepriseIdOrderByCreatedAtDesc(entrepriseId);
            }
        }

        return list.stream().map(p -> mapToDto(p, currentUser)).collect(Collectors.toList());
    }

    /**
     * Récupère un projet par son ID avec vérification des droits.
     */
    @Transactional(readOnly = true)
    public ProjectResponseDto getProjectById(Long id, Utilisateur currentUser) {
        Projet projet = projetRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Projet introuvable avec l'ID: " + id));

        verifyAccess(projet, currentUser);
        return mapToDto(projet, currentUser);
    }

    /**
     * Met à jour le statut d'un projet.
     */
    @Transactional
    public ProjectResponseDto updateProjectStatus(Long id, String newStatus, Utilisateur currentUser) {
        Projet projet = projetRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Projet introuvable avec l'ID: " + id));

        verifyEnterpriseOnly(currentUser);
        verifyAccess(projet, currentUser);
        String normalized = normalizeProjectStatut(newStatus);

        // Règle métier : On ne peut pas archiver directement un projet s'il n'a pas été clôturé via son dossier de clôture
        if ("ARCHIVE".equals(normalized) && !"ARCHIVE".equalsIgnoreCase(projet.getStatut())) {
            boolean isCloture = dossierClotureRepository.findByProjetId(id).isPresent();
            if (!isCloture) {
                throw new IllegalStateException("Un projet ne peut pas être archivé directement. Vous devez d'abord le clôturer depuis l'onglet « Livrables et clôture ».");
            }
        }

        projet.setStatut(normalized);
        Projet saved = projetRepository.save(projet);
        journalAuditService.logUserAction(currentUser, saved.getId(), null, "PROJET_STATUT", "PROJET",
                saved.getId(), saved.getNom() + " -> " + normalized);
        return mapToDto(saved, currentUser);
    }

    @Transactional
    public ProjectResponseDto updateProjectAssignments(Long projectId, ProjectAssignmentRequest request, Utilisateur currentUser) {
        verifyAdminOnly(currentUser);
        Projet projet = projetRepository.findByIdAndEntrepriseId(projectId, currentUser.getEntreprise().getId())
                .orElseThrow(() -> new IllegalArgumentException("Projet introuvable ou accès non autorisé."));

        LinkedHashSet<Long> requestedManagerIds = distinctIds(request.getManagerIds(), "Un manager ne peut être assigné qu'une seule fois au projet.");
        // Keep the legacy primary manager selected when a stale UI list omits it.
        if (projet.getManager() != null) requestedManagerIds.add(projet.getManager().getId());
        if (requestedManagerIds.isEmpty()) {
            throw new IllegalArgumentException("Un projet doit conserver au moins un manager assigné.");
        }
        List<Utilisateur> managers = new ArrayList<>();
        Set<Long> existingManagerIds = projet.getManagers().stream().map(Utilisateur::getId).collect(Collectors.toSet());
        for (Long id : requestedManagerIds) {
            Utilisateur manager = utilisateurRepository.findByIdAndEntrepriseIdAndProfil(id, currentUser.getEntreprise().getId(), "MANAGER")
                    .orElseThrow(() -> new IllegalArgumentException("Manager introuvable ou rattaché à une autre entreprise."));
            if (!Boolean.TRUE.equals(manager.getActif()) && !existingManagerIds.contains(id)) {
                throw new IllegalArgumentException("Un manager désactivé ne peut pas être assigné au projet.");
            }
            managers.add(manager);
        }
        projet.setManagers(managers);
        projet.setManager(managers.isEmpty() ? null : managers.get(0)); // legacy compatibility column

        LinkedHashSet<Long> requestedPartnerIds = distinctIds(request.getPartnerIds(), "Un partenaire ne peut être associé qu'une seule fois au projet.");
        List<Utilisateur> assignedPartners = new ArrayList<>();
        for (Volet volet : voletRepository.findAllByProjetIdAndType(projectId, "PARTENAIRE")) {
            Long partnerId = volet.getPartenaire() == null ? null : volet.getPartenaire().getId();
            if (partnerId != null && !requestedPartnerIds.contains(partnerId) && "ACTIF".equalsIgnoreCase(volet.getStatut())) {
                if (isProjectStarted(volet)) throw new IllegalStateException("Le projet a démarré : utilisez Changer de partenaire pour conserver l'historique.");
                volet.setStatut("FERME");
                volet.setClosedAt(LocalDateTime.now());
                volet.setPartenaireActifId(null);
                voletRepository.save(volet);
            }
        }
        for (Long partnerId : requestedPartnerIds) {
            Utilisateur partner = utilisateurRepository.findByIdAndEntrepriseIdAndRole(partnerId, currentUser.getEntreprise().getId(), "PARTENAIRE")
                    .orElseThrow(() -> new IllegalArgumentException("Partenaire introuvable ou rattaché à une autre entreprise."));
            assignedPartners.add(partner);
            Volet volet = voletRepository.findFirstByProjetIdAndPartenaireIdAndStatutOrderByCreatedAtDesc(projectId, partnerId, "ACTIF")
                    .or(() -> voletRepository.findFirstByProjetIdAndPartenaireIdOrderByCreatedAtDesc(projectId, partnerId))
                    .orElseGet(() ->
                    Volet.builder().projet(projet).type("PARTENAIRE").partenaire(partner).build());
            if (volet.getId() == null) projet.addVolet(volet);
            volet.setStatut("ACTIF");
            volet.setClosedAt(null);
            volet.setPartenaireActifId(partnerId);
            voletRepository.save(volet);
        }
        Projet saved = projetRepository.save(projet);
        String managerNames = managers.isEmpty() ? "aucun" : managers.stream().map(this::auditUserName).collect(Collectors.joining(", "));
        String partnerNames = assignedPartners.isEmpty() ? "aucun" : assignedPartners.stream().map(this::auditPartnerName).collect(Collectors.joining(", "));
        journalAuditService.logUserAction(currentUser, projectId, null, "PROJET_INTERVENANTS_MODIFIES", "PROJET", projectId,
                "Responsables : " + managerNames + " ; partenaires : " + partnerNames);
        return mapToDto(saved, currentUser);
    }

    private String auditUserName(Utilisateur user) {
        return ((user.getPrenom() == null ? "" : user.getPrenom()) + " " + (user.getNom() == null ? "" : user.getNom())).trim();
    }

    private String auditPartnerName(Utilisateur user) {
        return user.getRaisonSociale() == null || user.getRaisonSociale().isBlank() ? auditUserName(user) : user.getRaisonSociale();
    }

    private LinkedHashSet<Long> distinctIds(List<Long> ids, String duplicateMessage) {
        LinkedHashSet<Long> result = new LinkedHashSet<>();
        if (ids == null) return result;
        for (Long id : ids) {
            if (id == null || !result.add(id)) throw new DuplicatePartnerAssociationException(duplicateMessage);
        }
        return result;
    }

    private void verifyAdminOnly(Utilisateur user) {
        if (user == null || !"ENTREPRISE".equalsIgnoreCase(user.getRole()) || !"ADMIN".equalsIgnoreCase(user.getProfil())) {
            throw new SecurityException("Action réservée à l'administrateur de l'entreprise.");
        }
    }

    /**
     * Action sur un sujet d'échange (message, soumission, validation, réouverture).
     * Le projet ne recule pas : seul le sujet change de statut, l'historique reste
     * linéaire.
     */
    @Transactional
    public StepDto makeStepDecision(Long stepId, StepDecisionRequest request, Utilisateur currentUser) {
        WorkflowEtape etape = workflowEtapeRepository.findById(stepId)
                .orElseThrow(() -> new IllegalArgumentException("Étape introuvable avec l'ID: " + stepId));

        Volet volet = etape.getVolet();
        Projet projet = volet.getProjet();
        verifyAccess(projet, currentUser);
        if (!"ACTIF".equalsIgnoreCase(volet.getStatut()) || (etape.getWorkflowInstance() != null && !"ACTIF".equalsIgnoreCase(etape.getWorkflowInstance().getStatut()))) {
            throw new IllegalStateException("Ce volet ou workflow est clôturé et consultable en lecture seule.");
        }
        if ("CLOTURE".equalsIgnoreCase(projet.getStatut()) || "TERMINE".equalsIgnoreCase(projet.getStatut())) {
            throw new IllegalStateException("Le projet est clôturé, aucune validation autorisée.");
        }
        verifyVoletParticipant(volet, currentUser);

        String action = request.getAction() != null ? request.getAction().trim().toUpperCase() : "";
        String commentaire = request.getCommentaire() != null ? request.getCommentaire().trim() : "";

        // Bloquer les modifications si le projet est archivé ou en pause
        String projetStatut = (projet.getStatut() != null) ? projet.getStatut().toUpperCase() : "";
        if ("ARCHIVE".equals(projetStatut) || "CLOTURE".equals(projetStatut) || "TERMINE".equals(projetStatut)) {
            throw new IllegalStateException("Ce projet est archivé. Aucune modification du workflow n'est autorisée.");
        }
        if ("EN_PAUSE".equals(projetStatut)) {
            if (!"MESSAGE".equalsIgnoreCase(action)) {
                throw new IllegalStateException(
                        "Ce projet est en pause. Les validations et renvois sont suspendus. Seuls les messages sont autorisés.");
            }
        }

        String current = normalizeSujetStatut(etape.getStatut());

        if ("APPROUVER".equals(action) && !stepAllows(etape, "APPROUVER"))
            throw new IllegalStateException("L'approbation n'est pas autorisée pour cette étape.");
        if (List.of("REFUSER", "REJETER").contains(action) && !stepAllows(etape, "REJETER"))
            throw new IllegalStateException("Le rejet n'est pas autorisé pour cette étape.");
        if ("DEMANDER_MODIFICATION".equals(action) && !stepAllows(etape, "DEMANDER_MODIFICATION"))
            throw new IllegalStateException("La demande de modification n'est pas autorisée pour cette étape.");
        if ("RENVOYER".equals(action) && !stepAllows(etape, "REJETER"))
            throw new IllegalStateException("Le renvoi à une étape antérieure n'est pas autorisé pour cette étape.");

        String eventType;
        String statutApres = current;

        switch (action) {
            case "MESSAGE" -> {
                if (isClosed(current)) {
                    throw new IllegalArgumentException(
                            "Cette étape est validée. Rouvrez-la avec un motif pour continuer l'échange.");
                }
                if (commentaire.isBlank()) {
                    throw new IllegalArgumentException("Le message ne peut pas être vide.");
                }
                eventType = "MESSAGE";
            }
            case "SOUMETTRE_VALIDATION" -> {
                if (!isEntreprise(currentUser)) {
                    throw new SecurityException("Seule l'entreprise peut soumettre une étape à validation.");
                }
                if (isClosed(current)) {
                    throw new IllegalArgumentException("Cette étape est déjà validée. Rouvrez-la pour la modifier.");
                }
                if (!"EN_COURS".equals(current) && !"EN_REVISION".equals(current)) throw new IllegalStateException("Cette étape n'est pas encore disponible pour validation.");
                statutApres = "EN_ATTENTE_VALIDATION";
                eventType = "SOUMIS_VALIDATION";
            }
            case "APPROUVER" -> {
                if (!canValidateSujet(etape, currentUser)) {
                    throw new SecurityException(
                            "Vous n'êtes pas habilité à valider cette étape ou vous avez déjà validé votre composante.");
                }
                if (isClosed(current)) {
                    throw new IllegalArgumentException("Cette étape est déjà clôturée.");
                }

                String roleAut = etape.getRoleAutorise() != null ? etape.getRoleAutorise().toUpperCase() : "ENTREPRISE";
                boolean isEnt = isEntreprise(currentUser);
                String userFullName = (currentUser.getPrenom() + " " + currentUser.getNom()).trim();

                if (roleAut.contains("DOUBLE")) {
                    if (isEnt) {
                        etape.setValideParEntreprise(true);
                        etape.setEntrepriseValidateurNom(userFullName);
                        etape.setEntrepriseValideAt(LocalDateTime.now());
                    } else {
                        etape.setValideParTiers(true);
                        etape.setTiersValidateurNom(userFullName);
                        etape.setTiersValideAt(LocalDateTime.now());
                    }

                    boolean entOk = Boolean.TRUE.equals(etape.getValideParEntreprise());
                    boolean tiersOk = Boolean.TRUE.equals(etape.getValideParTiers());

                    if (entOk && tiersOk) {
                        statutApres = "VALIDEE";
                        eventType = "VALIDE";
                        etape.setDecisionAction("APPROUVER");
                        etape.setDecisionPar(currentUser);
                        etape.setDecisionAt(LocalDateTime.now());
                        etape.setDecisionCommentaire(commentaire.isBlank()
                                ? "Double validation finalisée (Entreprise & "
                                        + (volet.getType().equals("CLIENT") ? "Client" : "Partenaire") + ")."
                                : commentaire);
                        unlockNextStep(volet, etape);
                    } else {
                        statutApres = "EN_ATTENTE_VALIDATION";
                        eventType = "VALIDATION_PARTIELLE";
                        etape.setDecisionAction("APPROUVER_PARTIEL");
                        etape.setDecisionPar(currentUser);
                        etape.setDecisionAt(LocalDateTime.now());
                        String signataire = isEnt ? "l'Entreprise (" + userFullName + ")"
                                : (volet.getType().equals("CLIENT") ? "le Client" : "le Partenaire") + " ("
                                        + userFullName + ")";
                        String enAttenteDe = isEnt ? (volet.getType().equals("CLIENT") ? "du Client" : "du Partenaire")
                                : "de l'Entreprise";
                        etape.setDecisionCommentaire("Validé par " + signataire
                                + ". En attente de la seconde validation " + enAttenteDe + ".");
                    }
                } else {
                    statutApres = "VALIDEE";
                    eventType = "VALIDE";
                    etape.setDecisionAction("APPROUVER");
                    etape.setDecisionPar(currentUser);
                    etape.setDecisionAt(LocalDateTime.now());
                    etape.setDecisionCommentaire(commentaire.isBlank() ? null : commentaire);

                    if (isEnt) {
                        etape.setValideParEntreprise(true);
                        etape.setEntrepriseValidateurNom(userFullName);
                        etape.setEntrepriseValideAt(LocalDateTime.now());
                    } else {
                        etape.setValideParTiers(true);
                        etape.setTiersValidateurNom(userFullName);
                        etape.setTiersValideAt(LocalDateTime.now());
                    }

                    unlockNextStep(volet, etape);
                }
            }
            case "REFUSER", "REJETER", "DEMANDER_MODIFICATION" -> {
                if (!canValidateSujet(etape, currentUser)) {
                    throw new SecurityException("Vous n'êtes pas habilité à refuser cette étape.");
                }
                if (isClosed(current)) {
                    throw new IllegalArgumentException("Cette étape est déjà clôturée.");
                }
                if (commentaire.isBlank()) {
                    throw new IllegalArgumentException("Un motif de refus est obligatoire.");
                }
                // Le refus est tracé dans decisionAction et l'événement; l'étape revient à l'entreprise pour correction.
                statutApres = "EN_REVISION";
                eventType = "REFUS";
                etape.setDecisionAction("DEMANDER_MODIFICATION".equals(action) ? "DEMANDER_MODIFICATION" : "REFUSER");
                etape.setDecisionPar(currentUser);
                etape.setDecisionAt(LocalDateTime.now());
                etape.setDecisionCommentaire(commentaire);
                etape.setValideParEntreprise(false);
                etape.setValideParTiers(false);
            }
            case "RENVOYER" -> {
                if (!canValidateSujet(etape, currentUser)) {
                    throw new SecurityException("Vous n'êtes pas habilité à renvoyer cette étape.");
                }
                if (commentaire.isBlank()) {
                    throw new IllegalArgumentException("Un motif de renvoi est obligatoire.");
                }
                if (request.getCibleStepId() == null) {
                    throw new IllegalArgumentException("L'étape cible du renvoi est obligatoire.");
                }
                WorkflowEtape cible = workflowEtapeRepository.findById(request.getCibleStepId())
                        .orElseThrow(() -> new IllegalArgumentException("Étape cible introuvable."));
                if (!cible.getVolet().getId().equals(volet.getId())) {
                    throw new IllegalArgumentException("L'étape cible doit appartenir au même volet.");
                }

                // 1. L'étape courante est refusée/renvoyée avec motif
                statutApres = "REFUSEE";
                eventType = "RENVOI_PRECEDENT";
                etape.setDecisionAction("REFUSER");
                etape.setDecisionPar(currentUser);
                etape.setDecisionAt(LocalDateTime.now());
                etape.setDecisionCommentaire("Renvoi vers « " + cible.getNom() + " » : " + commentaire);
                etape.setValideParEntreprise(false);
                etape.setValideParTiers(false);

                // 2. Création immuable de la nouvelle ligne de réouverture sous l'étape cible
                List<WorkflowEtape> stepsInVolet = workflowEtapeRepository.findByVoletIdOrderByOrdreAsc(volet.getId());
                long countReopenings = stepsInVolet.stream()
                        .filter(s -> s.getNom().contains(cible.getNom()))
                        .count();
                int maxOrdre = stepsInVolet.stream().mapToInt(WorkflowEtape::getOrdre).max().orElse(0);

                String nouveauNom = cible.getNom() + " [Réouverture #" + countReopenings + "]";
                WorkflowEtape reopenedStep = WorkflowEtape.builder()
                        .volet(volet)
                        .workflowInstance(etape.getWorkflowInstance())
                        .ordre(maxOrdre + 1)
                        .nom(nouveauNom)
                        .roleAutorise(cible.getRoleAutorise())
                        .conditionsPassage("Suite au refus de l'étape « " + etape.getNom() + " » : " + commentaire)
                        .actionsPossibles("APPROUVER,REFUSER,RENVOYER")
                        .statut("EN_COURS")
                        .build();
                WorkflowEtape savedReopened = workflowEtapeRepository.save(reopenedStep);

                appendEvenement(savedReopened, volet, projet, currentUser, "REOUVERTURE",
                        "Étape rouverte suite au refus de l'étape « " + etape.getNom() + " » : " + commentaire,
                        "EN_COURS", null);
            }
            case "ROUVRIR" -> {
                if (!isEntreprise(currentUser)) throw new SecurityException("Seule l'entreprise peut rouvrir une étape déjà franchie.");
                if (!isClosed(current)) {
                    throw new IllegalArgumentException("Seules les étapes closes peuvent être rouvertes.");
                }
                if (commentaire.isBlank()) {
                    throw new IllegalArgumentException("Un motif est obligatoire pour rouvrir une étape validée.");
                }

                // Pour respecter l'immuabilité : on crée une nouvelle occurrence [Réouverture
                // #N]
                List<WorkflowEtape> stepsInVolet = workflowEtapeRepository.findByVoletIdOrderByOrdreAsc(volet.getId());
                long countReopenings = stepsInVolet.stream()
                        .filter(s -> s.getNom().contains(etape.getNom()))
                        .count();
                int maxOrdre = stepsInVolet.stream().mapToInt(WorkflowEtape::getOrdre).max().orElse(0);

                String nouveauNom = etape.getNom() + " [Réouverture #" + countReopenings + "]";
                WorkflowEtape reopenedStep = WorkflowEtape.builder()
                        .volet(volet)
                        .workflowInstance(etape.getWorkflowInstance())
                        .ordre(maxOrdre + 1)
                        .nom(nouveauNom)
                        .roleAutorise(etape.getRoleAutorise())
                        .conditionsPassage("Réouverture demandée : " + commentaire)
                        .actionsPossibles("APPROUVER,REFUSER,RENVOYER")
                        .statut("EN_COURS")
                        .build();
                WorkflowEtape savedReopened = workflowEtapeRepository.save(reopenedStep);

                appendEvenement(savedReopened, volet, projet, currentUser, "REOUVERTURE",
                        "Réouverture : " + commentaire, "EN_COURS", null);

                journalAuditService.logUserAction(currentUser, projet.getId(), volet.getId(), "REOUVERTURE",
                        "ECHANGE_SUJET",
                        savedReopened.getId(), savedReopened.getNom() + " créé");

                return mapStepToDto(savedReopened,
                        echangeEvenementRepository.findBySujetIdOrderByCreatedAtAsc(savedReopened.getId()));
            }
            case "MODIFIER" -> {
                if (!isEntreprise(currentUser)) throw new SecurityException("Seule l'entreprise peut corriger une étape rejetée.");
                if (isClosed(current)) {
                    throw new IllegalArgumentException(
                            "Utilisez « Rouvrir l'étape » avec un motif pour revenir sur un accord.");
                }
                statutApres = "EN_COURS";
                eventType = "MESSAGE";
                etape.setDecisionAction("CORRECTION_EN_COURS");
            }
            default -> throw new IllegalArgumentException("Action inconnue: " + action);
        }

        etape.setStatut(statutApres);
        WorkflowEtape saved = workflowEtapeRepository.save(etape);
        appendEvenement(saved, volet, projet, currentUser, eventType,
                commentaire.isBlank() ? defaultEventMessage(eventType, saved.getNom()) : commentaire,
                statutApres, null);
        journalAuditService.logUserAction(currentUser, projet.getId(), volet.getId(), eventType, "ECHANGE_SUJET",
                saved.getId(), saved.getNom() + " → " + statutApres);

        // ── Notification n8n : étape workflow validée ─────────────────────────
        if ("VALIDEE".equals(statutApres)) {
            try {
                List<String> managersEmails = projet.getManagers().stream()
                        .map(Utilisateur::getEmail)
                        .collect(Collectors.toList());

                String partenaireEmail = (volet.getPartenaire() != null && volet.getPartenaire().getEmail() != null)
                        ? volet.getPartenaire().getEmail() : "";
                String clientEmail = projet.getClient() != null ? projet.getClient().getEmail() : "";
                String destinataireEmail = "PARTENAIRE".equalsIgnoreCase(volet.getType())
                        ? partenaireEmail : clientEmail;

                Map<String, Object> payload = new LinkedHashMap<>();
                payload.put("etapeId",           saved.getId());
                payload.put("etapeNom",          saved.getNom() != null ? saved.getNom() : "");
                payload.put("projetId",          projet.getId());
                payload.put("projetNom",         projet.getNom() != null ? projet.getNom() : "");
                payload.put("voletType",         volet.getType() != null ? volet.getType() : "");
                payload.put("validePar",         (currentUser.getPrenom() + " " + currentUser.getNom()).trim());
                payload.put("clientEmail",       clientEmail);
                payload.put("partenaireEmail",   partenaireEmail);
                payload.put("destinataireEmail", destinataireEmail);
                payload.put("managersEmails",    managersEmails);
                payload.put("frontendUrl",       "http://localhost:5173");

                notifyN8n("workflow-step-validated", payload);
            } catch (Exception ex) {
                log.warn("[n8n] Notification workflow-step-validated ignorée : {}", ex.getMessage());
            }
        }
        // ─────────────────────────────────────────────────────────────────────

        return mapStepToDto(saved, echangeEvenementRepository.findBySujetIdOrderByCreatedAtAsc(saved.getId()));
    }

    @Transactional
    public StepDto createSujet(Long projectId, Long voletId, SujetCreateRequest request, Utilisateur currentUser) {
        Projet projet = projetRepository.findById(projectId)
                .orElseThrow(() -> new IllegalArgumentException("Projet introuvable ID: " + projectId));
        verifyAccess(projet, currentUser);
        if (!isEntreprise(currentUser)) {
            throw new SecurityException("Seule l'entreprise peut ouvrir une nouvelle étape.");
        }

        String projetStatut = (projet.getStatut() != null) ? projet.getStatut().toUpperCase() : "";
        if ("ARCHIVE".equals(projetStatut) || "CLOTURE".equals(projetStatut) || "TERMINE".equals(projetStatut)) {
            throw new IllegalStateException("Ce projet est archivé. Aucune création d'étape n'est autorisée.");
        }
        if ("EN_PAUSE".equals(projetStatut)) {
            throw new IllegalStateException("Ce projet est en pause. La création de nouvelles étapes est suspendue.");
        }

        Volet volet = voletRepository.findById(voletId)
                .orElseThrow(() -> new IllegalArgumentException("Volet introuvable ID: " + voletId));
        if (!volet.getProjet().getId().equals(projectId)) {
            throw new IllegalArgumentException("Ce volet n'appartient pas à ce projet.");
        }
        verifyVoletAccess(volet, currentUser);
        if (!"ACTIF".equalsIgnoreCase(volet.getStatut())) {
            throw new IllegalStateException("Ce volet est fermé et son historique est en lecture seule.");
        }

        WorkflowInstance activeInstance = workflowInstanceRepository.findByVoletIdAndStatut(voletId, "ACTIF").orElseGet(() ->
                workflowInstanceRepository.save(WorkflowInstance.builder().volet(volet).nom("Workflow personnalisé")
                        .statut("ACTIF").activeVoletId(voletId).createdBy(currentUser).build()));
        List<WorkflowEtape> activeSteps = workflowEtapeRepository.findByWorkflowInstanceIdOrderByOrdreAsc(activeInstance.getId());
        int nextOrdre = activeSteps.stream().mapToInt(e -> e.getOrdre() != null ? e.getOrdre() : 0).max().orElse(0) + 1;
        String role = normalizeRole(request.getRoleAutorise(), request.getRoleAutorise(),
                "PARTENAIRE".equalsIgnoreCase(volet.getType()) ? "PARTENAIRE" : "CLIENT");
        WorkflowEtape sujet = WorkflowEtape.builder()
                .volet(volet)
                .workflowInstance(activeInstance)
                .ordre(nextOrdre)
                .nom(request.getNom().trim())
                .description(request.getDescription())
                .roleAutorise(role)
                .actionsPossibles(request.getActionsPossibles() != null ? request.getActionsPossibles() : "APPROUVER,REJETER,DEMANDER_MODIFICATION,ROUVRIR")
                .statut(activeSteps.stream().noneMatch(e -> List.of("EN_COURS", "EN_ATTENTE_VALIDATION", "EN_REVISION").contains(normalizeSujetStatut(e.getStatut())))
                        ? activeStatusForRole(role) : "A_VENIR")
                .build();
        WorkflowEtape saved = workflowEtapeRepository.save(sujet);
        appendEvenement(saved, volet, projet, currentUser, "SUJET_CREE",
                "Création de l'étape « " + saved.getNom() + " »", saved.getStatut(), null);
        journalAuditService.logUserAction(currentUser, projet.getId(), volet.getId(), "SUJET_CREE", "ECHANGE_SUJET",
                saved.getId(), saved.getNom());
        return mapStepToDto(saved, echangeEvenementRepository.findBySujetIdOrderByCreatedAtAsc(saved.getId()));
    }

    @Transactional(readOnly = true)
    public List<EchangeEvenementDto> getSujetFil(Long sujetId, Utilisateur currentUser) {
        WorkflowEtape etape = workflowEtapeRepository.findById(sujetId)
                .orElseThrow(() -> new IllegalArgumentException("Étape introuvable."));
        verifyAccess(etape.getVolet().getProjet(), currentUser);
        verifyVoletParticipant(etape.getVolet(), currentUser);
        return echangeEvenementRepository.findBySujetIdOrderByCreatedAtAsc(sujetId).stream()
                .map(this::mapEvenementToDto)
                .collect(Collectors.toList());
    }

    /**
     * Récupère la liste des managers disponibles dans l'entreprise pour
     * assignation.
     * Uniquement les utilisateurs ayant le profil MANAGER (et non ADMIN).
     */
    @Transactional(readOnly = true)
    public List<Map<String, Object>> getAvailableManagers(Utilisateur currentUser) {
        return getAvailableManagers(currentUser, false, null);
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> getAvailableManagers(Utilisateur currentUser, boolean includeInactive, Long projectId) {
        if (currentUser.getEntreprise() == null)
            return Collections.emptyList();
        Long entId = currentUser.getEntreprise().getId();

        Set<Long> alreadyAssigned = Collections.emptySet();
        if (includeInactive) {
            verifyAdminOnly(currentUser);
            Projet projet = projetRepository.findByIdAndEntrepriseId(projectId, entId)
                    .orElseThrow(() -> new IllegalArgumentException("Projet introuvable ou accès non autorisé."));
            alreadyAssigned = projet.getManagers().stream().map(Utilisateur::getId).collect(Collectors.toSet());
        }
        final Set<Long> assignedIds = alreadyAssigned;

        List<Utilisateur> managers = utilisateurRepository.findByEntrepriseIdAndProfil(entId, "MANAGER");
        return managers.stream()
                .filter(u -> Boolean.TRUE.equals(u.getActif()) || assignedIds.contains(u.getId()))
                .map(u -> {
                    Map<String, Object> map = new HashMap<>();
                    map.put("id", u.getId());
                    map.put("nom", (u.getPrenom() + " " + u.getNom()).trim());
                    map.put("email", u.getEmail());
                    map.put("profil", u.getProfil());
                    map.put("actif", Boolean.TRUE.equals(u.getActif()));
                    return map;
                })
                .collect(Collectors.toList());
    }

    /**
     * Permet à l'administrateur de créer un compte Manager au sein de son
     * entreprise.
     */
    @Transactional
    public Map<String, Object> createManager(CreateManagerRequest request, Utilisateur currentUser) {
        if (!"ENTREPRISE".equalsIgnoreCase(currentUser.getRole())
                || !"ADMIN".equalsIgnoreCase(currentUser.getProfil())) {
            throw new SecurityException("Seul l'administrateur de l'entreprise peut ajouter un manager.");
        }
        Entreprise entreprise = currentUser.getEntreprise();
        if (entreprise == null) {
            throw new IllegalArgumentException("Entreprise introuvable pour l'administrateur connecté.");
        }

        String email = request.getEmail().trim().toLowerCase();
        if (utilisateurRepository.existsByEmail(email)) {
            throw new IllegalArgumentException("Cet email est déjà utilisé par un autre compte.");
        }

        String rawPassword = request.getMotDePasse();
        if (rawPassword == null || rawPassword.isBlank()) {
            rawPassword = "Password123!";
        }

        Utilisateur manager = Utilisateur.builder()
                .entreprise(entreprise)
                .email(email)
                .motDePasseHash(passwordEncoder.encode(rawPassword))
                .nom(request.getNom().trim())
                .prenom(request.getPrenom().trim())
                .telephone(request.getTelephone())
                .role("ENTREPRISE")
                .profil("MANAGER")
                .actif(true)
                .createdBy(currentUser.getId())
                .build();

        Utilisateur saved = utilisateurRepository.save(manager);
        journalAuditService.logUserAction(currentUser, null, null, "MANAGER_CREE", "MANAGER",
                saved.getId(), saved.getPrenom() + " " + saved.getNom() + " — " + saved.getEmail());

        Map<String, Object> map = new HashMap<>();
        map.put("id", saved.getId());
        map.put("nom", (saved.getPrenom() + " " + saved.getNom()).trim());
        map.put("email", saved.getEmail());
        map.put("profil", saved.getProfil());
        return map;
    }

    /**
     * Crée une tâche rattachée à un volet spécifique du projet.
     *
     * <p>Réservé à l'Admin et au Manager assigné au projet. La tâche est
     * toujours adressée à l'interlocuteur unique du volet (le client pour un
     * volet client, le partenaire pour un volet partenaire).</p>
     */
    @Transactional
    public TaskResponseDto createTask(Long projectId, Long voletId, TaskCreateRequest request,
            Utilisateur currentUser) {
        Projet projet = projetRepository.findById(projectId)
                .orElseThrow(() -> new IllegalArgumentException("Projet introuvable ID: " + projectId));
        // verifyAccess : Admin OK, Manager uniquement sur ses projets, Client/Partenaires
        // bloqués plus bas.
        verifyAccess(projet, currentUser);

        String role = currentUser.getRole() != null ? currentUser.getRole().toUpperCase() : "";
        if (!"ENTREPRISE".equals(role)) {
            throw new SecurityException("Seuls l'Admin et le Manager assigné peuvent créer une tâche.");
        }

        // Projet clôturé : aucune écriture, quelle que soit la suite.
        String projetStatut = projet.getStatut() != null ? projet.getStatut().toUpperCase() : "";
        if ("ARCHIVE".equals(projetStatut) || "CLOTURE".equals(projetStatut) || "TERMINE".equals(projetStatut)) {
            throw new IllegalStateException("Ce projet est clôturé : aucune création de tâche n'est autorisée.");
        }

        Volet volet = voletRepository.findById(voletId)
                .orElseThrow(() -> new IllegalArgumentException("Volet introuvable ID: " + voletId));
        if (!volet.getProjet().getId().equals(projectId)) {
            throw new IllegalArgumentException("Ce volet n'appartient pas à ce projet.");
        }
        if ("FERME".equalsIgnoreCase(volet.getStatut())) {
            throw new IllegalStateException("Ce volet est fermé : aucune création de tâche n'est autorisée.");
        }

        // Un seul responsable possible : l'interlocuteur du volet.
        Utilisateur interlocuteur = "PARTENAIRE".equalsIgnoreCase(volet.getType())
                ? volet.getPartenaire()
                : projet.getClient();
        if (interlocuteur == null) {
            throw new IllegalArgumentException("Aucun interlocuteur n'est rattaché à ce volet.");
        }
        if (request.getResponsableId() != null && !request.getResponsableId().equals(interlocuteur.getId())) {
            throw new IllegalArgumentException(
                    "Le responsable doit être l'interlocuteur du volet sélectionné.");
        }

        if (request.getDateEcheance() != null && request.getDateEcheance().isBefore(LocalDate.now())) {
            throw new IllegalArgumentException("L'échéance ne peut pas être dans le passé.");
        }

        String priorite = request.getPriorite() != null ? request.getPriorite().trim().toUpperCase() : "NORMALE";
        if (!TASK_PRIORITES.contains(priorite)) {
            throw new IllegalArgumentException("Priorité invalide. Utilisez BASSE, NORMALE ou HAUTE.");
        }

        String statut = "A_FAIRE";

        Tache tache = Tache.builder()
                .projet(projet)
                .volet(volet)
                .titre(request.getTitre().trim())
                .description(request.getDescription())
                .statut(statut)
                .priorite(priorite)
                .dateEcheance(request.getDateEcheance())
                .auteur(currentUser)
                .responsable(interlocuteur)
                .build();

        Tache saved = tacheRepository.save(tache);
        journalAuditService.logUserAction(currentUser, projet.getId(), volet.getId(), "TACHE_CREEE", "TACHE",
                saved.getId(), saved.getTitre());
        return mapTaskToDto(saved);
    }

    /**
     * Récupère les tâches d'un volet donné.
     */
    @Transactional(readOnly = true)
    public List<TaskResponseDto> getTasksForVolet(Long voletId, Utilisateur currentUser) {
        Volet volet = voletRepository.findById(voletId)
                .orElseThrow(() -> new IllegalArgumentException("Volet introuvable ID: " + voletId));
        verifyAccess(volet.getProjet(), currentUser);
        verifyVoletAccess(volet, currentUser);

        List<Tache> taches = tacheRepository.findByVoletIdOrderByCreatedAtDesc(voletId);
        if ("CLIENT".equalsIgnoreCase(currentUser.getRole()) || "PARTENAIRE".equalsIgnoreCase(currentUser.getRole())) {
            // Le client et le partenaire ne voient que les tâches qui leur sont assignées dans leur volet.
            taches = taches.stream()
                    .filter(t -> t.getResponsable() != null && t.getResponsable().getId().equals(currentUser.getId()))
                    .collect(Collectors.toList());
        }

        return taches.stream()
                .map(this::mapTaskToDto)
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public List<TaskResponseDto> getTasksForVolet(Long projectId, Long voletId, Utilisateur currentUser) {
        Volet volet = voletRepository.findById(voletId)
                .orElseThrow(() -> new IllegalArgumentException("Volet introuvable ID: " + voletId));
        if (volet.getProjet() == null || !volet.getProjet().getId().equals(projectId)) {
            throw new SecurityException("Le volet ne fait pas partie du projet demandé.");
        }
        return getTasksForVolet(voletId, currentUser);
    }

    /**
     * Met à jour le statut d'une tâche (A_FAIRE, EN_COURS, TERMINEE).
     */
    @Transactional
    public TaskResponseDto updateTaskStatus(Long taskId, String newStatus, Utilisateur currentUser) {
        Tache tache = tacheRepository.findById(taskId)
                .orElseThrow(() -> new IllegalArgumentException("Tâche introuvable ID: " + taskId));
        verifyAccess(tache.getProjet(), currentUser);
        if (tache.getVolet() != null) {
            verifyVoletAccess(tache.getVolet(), currentUser);
            if (!"ACTIF".equalsIgnoreCase(tache.getVolet().getStatut())) {
                throw new SecurityException("Ce volet est fermé et son historique est en lecture seule.");
            }
        }

        String projetStatut = tache.getProjet().getStatut() != null
                ? tache.getProjet().getStatut().toUpperCase() : "";
        boolean projetCloture = "CLOTURE".equals(projetStatut) || "TERMINE".equals(projetStatut)
                || "ARCHIVE".equals(projetStatut);

        verifyTaskStatusAccess(tache, currentUser, projetCloture);

        String statut = newStatus != null ? newStatus.trim().toUpperCase() : "";
        if (!TASK_STATUTS.contains(statut)) {
            throw new IllegalArgumentException(
                    "Statut de tâche invalide. Utilisez A_FAIRE, EN_COURS, EN_ATTENTE_VALIDATION ou TERMINEE.");
        }
        String ancienStatut = tache.getStatut();
        if (Objects.equals(ancienStatut, statut)) return mapTaskToDto(tache);
        tache.setStatut(statut);
        Tache saved = tacheRepository.save(tache);
        journalAuditService.logUserAction(currentUser,
                tache.getProjet().getId(), tache.getVolet().getId(),
                "TACHE_STATUT", "TACHE", saved.getId(), ancienStatut + " → " + statut);
        return mapTaskToDto(saved);
    }

    @Transactional
    public TaskResponseDto managerTaskTransition(Long taskId, String targetStatus, String motif, Utilisateur user) {
        Tache task = tacheRepository.findById(taskId)
                .orElseThrow(() -> new IllegalArgumentException("Tâche introuvable."));
        if (!isManager(user) || task.getAuteur() == null || !Objects.equals(task.getAuteur().getId(), user.getId()))
            throw new SecurityException("Seul le manager créateur peut effectuer cette action.");
        verifyTaskOpen(task);
        String old = task.getStatut();
        if ("ANNULEE".equals(targetStatus)) {
            if (Set.of("TERMINEE", "ANNULEE").contains(String.valueOf(old).toUpperCase(Locale.ROOT))) throw new IllegalArgumentException("Une tâche terminée ou annulée ne peut pas être annulée.");
        } else if ("EN_COURS".equals(targetStatus)) {
            if (!Set.of("TERMINEE", "ANNULEE").contains(String.valueOf(old).toUpperCase(Locale.ROOT))) throw new IllegalArgumentException("Seule une tâche terminée ou annulée peut être rouverte.");
            if (motif == null || motif.isBlank()) throw new IllegalArgumentException("Le motif de réouverture est obligatoire.");
        } else throw new IllegalArgumentException("Transition de tâche invalide.");
        task.setStatut(targetStatus);
        Tache saved = tacheRepository.save(task);
        journalAuditService.logUserAction(user, task.getProjet().getId(), task.getVolet().getId(),
                "TACHE_STATUT", "TACHE", task.getId(), old + " → " + targetStatus + (motif == null || motif.isBlank() ? "" : " | Motif : " + motif.trim()));
        return mapTaskToDto(saved);
    }

    private void verifyTaskStatusAccess(Tache task, Utilisateur user, boolean closed) {
        if (closed || task.getVolet() == null || "FERME".equalsIgnoreCase(task.getVolet().getStatut()))
            throw new SecurityException("Le projet est clôturé ou le volet fermé, modification impossible.");
        if (isManager(user) || isAdmin(user)) throw new SecurityException("Seul le responsable de la tâche peut modifier son statut.");
        if (!Set.of("CLIENT", "PARTENAIRE").contains(user.getRole().toUpperCase(Locale.ROOT))
                || task.getResponsable() == null || !Objects.equals(task.getResponsable().getId(), user.getId()))
            throw new SecurityException("Seul le responsable de la tâche peut modifier son statut.");
        if ("PARTENAIRE".equalsIgnoreCase(user.getRole()) && (task.getVolet().getPartenaire() == null
                || !Objects.equals(task.getVolet().getPartenaire().getId(), user.getId())))
            throw new SecurityException("Seul le responsable de la tâche peut modifier son statut.");
        if ("CLIENT".equalsIgnoreCase(user.getRole()) && (task.getVolet().getType() != null
                && "PARTENAIRE".equalsIgnoreCase(task.getVolet().getType())))
            throw new SecurityException("Seul le responsable de la tâche peut modifier son statut.");
    }

    private void verifyTaskOpen(Tache task) {
        String status = task.getProjet() != null && task.getProjet().getStatut() != null
                ? task.getProjet().getStatut().toUpperCase(Locale.ROOT) : "";
        if (task.getProjet() == null || task.getVolet() == null
                || Set.of("CLOTURE", "TERMINE", "ARCHIVE").contains(status)
                || "FERME".equalsIgnoreCase(task.getVolet().getStatut()))
            throw new SecurityException("Le projet est clôturé ou le volet fermé.");
    }

    private boolean isManager(Utilisateur user) { return user != null && "MANAGER".equalsIgnoreCase(user.getProfil()); }
    private boolean isAdmin(Utilisateur user) { return user != null && "ADMIN".equalsIgnoreCase(user.getProfil()); }

    // ────────────────────── Helpers de Mapping ──────────────────────

    private ProjectResponseDto mapToDto(Projet projet) {
        return mapToDto(projet, null);
    }

    private ProjectResponseDto mapToDto(Projet projet, Utilisateur currentUser) {
        Utilisateur client = projet.getClient();
        List<Utilisateur> managers = projet.getManagers() == null ? Collections.emptyList() : projet.getManagers();
        // The relation may contain repeated rows in databases created before the
        // project_manager unique constraint was added. Keep the API response
        // stable and show each manager account only once.
        Map<Long, Utilisateur> distinctManagers = new LinkedHashMap<>();
        for (Utilisateur assignedManager : managers) {
            if (assignedManager != null && assignedManager.getId() != null) {
                distinctManagers.putIfAbsent(assignedManager.getId(), assignedManager);
            }
        }
        managers = new ArrayList<>(distinctManagers.values());
        Utilisateur legacyManager = projet.getManager();
        if (managers.isEmpty() && legacyManager != null && "MANAGER".equalsIgnoreCase(legacyManager.getProfil())) {
            managers = List.of(legacyManager);
        }
        Utilisateur manager = managers.isEmpty() ? null : managers.get(0);

        String role = currentUser != null && currentUser.getRole() != null ? currentUser.getRole().toUpperCase()
                : "ENTREPRISE";

        String clientNom = "";
        String clientEntreprise = "";
        if ("PARTENAIRE".equals(role)) {
            clientNom = "Client Confidentiel";
            clientEntreprise = "Confidentiel";
        } else if (client != null) {
            clientEntreprise = client.getRaisonSociale() != null ? client.getRaisonSociale() : "";
            clientNom = (client.getPrenom() != null ? client.getPrenom() : "") + " " +
                    (client.getNom() != null ? client.getNom() : "");
            clientNom = clientNom.trim();
            if (clientNom.isEmpty())
                clientNom = clientEntreprise;
        }

        String managerNom = "";
        if (manager != null) {
            managerNom = ((manager.getPrenom() != null ? manager.getPrenom() : "") + " " +
                    (manager.getNom() != null ? manager.getNom() : "")).trim();
        }

        String formattedEcheance = "";
        if (projet.getDateFin() != null) {
            try {
                formattedEcheance = projet.getDateFin().format(DISPLAY_DATE_FORMAT);
            } catch (Exception e) {
                formattedEcheance = projet.getDateFin().toString();
            }
        }

        // Volets & Partenaires
        List<VoletDto> voletDtos = new ArrayList<>();
        List<PartnerSummaryDto> partners = new ArrayList<>();
        int totalSteps = 0;
        int validatedSteps = 0;
        int waitingSteps = 0;
        int totalProjectTasks = 0;

        if (projet.getVolets() != null) {
            for (Volet volet : projet.getVolets()) {
                // RG-06 Cloisonnement étanche inter-volets
                if ("PARTENAIRE".equals(role)) {
                    if (!"PARTENAIRE".equalsIgnoreCase(volet.getType()))
                        continue;
                    if (volet.getPartenaire() == null || !volet.getPartenaire().getId().equals(currentUser.getId()))
                        continue;
                } else if ("CLIENT".equals(role)) {
                    if (!"CLIENT".equalsIgnoreCase(volet.getType()))
                        continue;
                }
                VoletDto vDto = VoletDto.builder()
                        .id(volet.getId())
                        .type(volet.getType())
                        .statut(volet.getStatut())
                        .build();

                List<WorkflowInstance> workflowHistory = workflowInstanceRepository.findByVoletIdOrderByCreatedAtDesc(volet.getId());
                WorkflowInstance activeWorkflow = workflowHistory.stream().filter(w -> "ACTIF".equalsIgnoreCase(w.getStatut())).findFirst().orElse(null);
                vDto.setWorkflowActif(activeWorkflow != null);
                vDto.setWorkflowId(activeWorkflow == null ? null : activeWorkflow.getId());
                vDto.setWorkflowNom(activeWorkflow == null ? null : activeWorkflow.getNom());
                vDto.setWorkflowHistorique(workflowHistory.stream().filter(w -> activeWorkflow == null || !w.getId().equals(activeWorkflow.getId())).map(w -> {
                    Map<String, Object> item = new LinkedHashMap<>();
                    item.put("id", w.getId()); item.put("nom", w.getNom()); item.put("statut", w.getStatut());
                    item.put("createdAt", w.getCreatedAt()); item.put("closedAt", w.getClosedAt());
                    item.put("etapes", workflowEtapeRepository.findByWorkflowInstanceIdOrderByOrdreAsc(w.getId()).stream()
                            .map(step -> mapStepToDto(step, echangeEvenementRepository.findBySujetIdOrderByCreatedAtAsc(step.getId()))).toList());
                    return item;
                }).toList());

                if ("PARTENAIRE".equals(volet.getType()) && volet.getPartenaire() != null) {
                    Utilisateur p = volet.getPartenaire();
                    vDto.setPartenaireId(p.getId());
                    String pNom = p.getRaisonSociale() != null ? p.getRaisonSociale()
                            : (p.getPrenom() + " " + p.getNom()).trim();
                    vDto.setPartenaireNom(pNom);

                    if ("ACTIF".equalsIgnoreCase(volet.getStatut())) partners.add(PartnerSummaryDto.builder()
                            .id(p.getId())
                            .nom(pNom)
                            .raisonSociale(p.getRaisonSociale())
                            .email(p.getEmail())
                            .code(pNom.length() >= 2 ? pNom.substring(0, 2).toUpperCase() : "PA")
                            .build());
                }

                List<EchangeEvenement> voletEvents = echangeEvenementRepository
                        .findByVoletIdOrderByCreatedAtAsc(volet.getId());
                Map<Long, List<EchangeEvenement>> eventsBySujet = voletEvents.stream()
                        .filter(ev -> ev.getSujet() != null)
                        .collect(Collectors.groupingBy(ev -> ev.getSujet().getId()));

                List<WorkflowEtape> visibleSteps = activeWorkflow == null
                        ? workflowEtapeRepository.findByVoletIdOrderByOrdreAsc(volet.getId()).stream().filter(e -> e.getWorkflowInstance() == null).toList()
                        : workflowEtapeRepository.findByWorkflowInstanceIdOrderByOrdreAsc(activeWorkflow.getId());
                List<StepDto> sDtos = new ArrayList<>();
                if (visibleSteps != null) {
                    for (WorkflowEtape e : visibleSteps) {
                        totalSteps++;
                        String st = normalizeSujetStatut(e.getStatut());
                        if ("VALIDEE".equals(st)) {
                            validatedSteps++;
                        } else if ("EN_ATTENTE_VALIDATION".equals(st)) {
                            waitingSteps++;
                        }
                        sDtos.add(mapStepToDto(e, eventsBySujet.getOrDefault(e.getId(), Collections.emptyList())));
                    }
                }
                vDto.setEtapes(sDtos);

                // Tâches du volet
                List<Tache> tasks = tacheRepository.findByVoletIdOrderByCreatedAtDesc(volet.getId());
                List<TaskResponseDto> taskDtos = tasks.stream().map(this::mapTaskToDto).collect(Collectors.toList());
                vDto.setTaches(taskDtos);
                vDto.setTotalTasks(tasks.size());
                vDto.setCompletedTasks(
                        (int) tasks.stream().filter(t -> "TERMINEE".equalsIgnoreCase(t.getStatut())).count());
                vDto.setDocumentCount(0);
                totalProjectTasks += tasks.size();

                voletDtos.add(vDto);
            }
        }

        int avancement = totalSteps > 0 ? (int) Math.round(((double) validatedSteps / totalSteps) * 100) : 0;
        List<Long> visibleVoletIds = voletDtos.stream().map(VoletDto::getId).toList();
        int messagesCount = visibleVoletIds.isEmpty() ? 0 : Math.toIntExact(
                messageRepository.countByProjetIdAndVoletIdInAndSupprimeFalse(projet.getId(), visibleVoletIds));

        return ProjectResponseDto.builder()
                .id(projet.getId())
                .code(projet.getCode() != null ? projet.getCode() : "PRJ-" + projet.getId())
                .nom(projet.getNom())
                .description(projet.getDescription())
                .statut(projet.getStatut())
                .dateDebut(projet.getDateDebut())
                .dateFin(projet.getDateFin())
                .dateEcheance(formattedEcheance)
                .avancement(avancement)
                .clientId(client != null ? client.getId() : null)
                .clientNom(clientEntreprise.isEmpty() ? clientNom : clientEntreprise)
                .clientEntreprise(clientEntreprise)
                .clientEmail(client != null ? client.getEmail() : null)
                .managerId(manager != null ? manager.getId() : null)
                .managerNom(managerNom)
                .managerEmail(manager != null ? manager.getEmail() : null)
                .managers(managers.isEmpty() ? (managerNom.isEmpty() ? Collections.emptyList() : List.of(managerNom))
                        : managers.stream().map(m -> (m.getPrenom() + " " + m.getNom()).trim()).toList())
                .managerIds(managers.stream().map(Utilisateur::getId).toList())
                .tachesCount(totalProjectTasks)
                .messagesCount(messagesCount)
                .sujetsTotal(totalSteps)
                .sujetsApprouves(validatedSteps)
                .sujetsEnAttente(waitingSteps)
                .volets(voletDtos)
                .partenaires(currentUser != null && "CLIENT".equalsIgnoreCase(currentUser.getRole())
                        ? Collections.emptyList()
                        : partners)
                .createdAt(projet.getCreatedAt())
                .updatedAt(projet.getUpdatedAt())
                .build();
    }

    private TaskResponseDto mapTaskToDto(Tache t) {
        String auteurNom = t.getAuteur() != null ? (t.getAuteur().getPrenom() + " " + t.getAuteur().getNom()).trim()
                : "";
        String respNom = t.getResponsable() != null
                ? (t.getResponsable().getPrenom() + " " + t.getResponsable().getNom()).trim()
                : "";
        String formattedEcheance = "";
        if (t.getDateEcheance() != null) {
            try {
                formattedEcheance = t.getDateEcheance().format(DISPLAY_DATE_FORMAT);
            } catch (Exception e) {
                formattedEcheance = t.getDateEcheance().toString();
            }
        }

        return TaskResponseDto.builder()
                .id(t.getId())
                .projetId(t.getProjet() != null ? t.getProjet().getId() : null)
                .voletId(t.getVolet() != null ? t.getVolet().getId() : null)
                .titre(t.getTitre())
                .description(t.getDescription())
                .statut(t.getStatut())
                .priorite(t.getPriorite())
                .dateEcheance(t.getDateEcheance())
                .formattedEcheance(formattedEcheance)
                .auteurId(t.getAuteur() != null ? t.getAuteur().getId() : null)
                .auteurNom(auteurNom)
                .responsableId(t.getResponsable() != null ? t.getResponsable().getId() : null)
                .responsableNom(respNom)
                .createdAt(t.getCreatedAt())
                .updatedAt(t.getUpdatedAt())
                .build();
    }

    private StepDto mapStepToDto(WorkflowEtape e) {
        return mapStepToDto(e, Collections.emptyList());
    }

    private StepDto mapStepToDto(WorkflowEtape e, List<EchangeEvenement> evenements) {
        String validator = "Entreprise";
        if ("CLIENT".equalsIgnoreCase(e.getRoleAutorise()))
            validator = "Client";
        else if ("PARTENAIRE".equalsIgnoreCase(e.getRoleAutorise()))
            validator = "Partenaire";
        else if ("DOUBLE_VALIDATION".equalsIgnoreCase(e.getRoleAutorise()))
            validator = "Double validation";

        String decisionParNom = "";
        if (e.getDecisionPar() != null) {
            decisionParNom = (e.getDecisionPar().getPrenom() + " " + e.getDecisionPar().getNom()).trim();
        }

        return StepDto.builder()
                .id(e.getId())
                .ordre(e.getOrdre())
                .nom(e.getNom())
                .description(e.getDescription())
                .roleAutorise(e.getRoleAutorise())
                .validateur(validator)
                .conditionsPassage(e.getConditionsPassage())
                .actionsPossibles(e.getActionsPossibles())
                .statut(normalizeSujetStatut(e.getStatut()))
                .decisionAction(e.getDecisionAction())
                .decisionCommentaire(e.getDecisionCommentaire())
                .decisionParNom(decisionParNom)
                .decisionAt(e.getDecisionAt() != null ? e.getDecisionAt().toString() : null)
                .valideParEntreprise(Boolean.TRUE.equals(e.getValideParEntreprise()))
                .entrepriseValidateurNom(e.getEntrepriseValidateurNom())
                .entrepriseValideAt(e.getEntrepriseValideAt() != null ? e.getEntrepriseValideAt().toString() : null)
                .valideParTiers(Boolean.TRUE.equals(e.getValideParTiers()))
                .tiersValidateurNom(e.getTiersValidateurNom())
                .tiersValideAt(e.getTiersValideAt() != null ? e.getTiersValideAt().toString() : null)
                .evenements(evenements.stream().map(this::mapEvenementToDto).collect(Collectors.toList()))
                .build();
    }

    private EchangeEvenementDto mapEvenementToDto(EchangeEvenement ev) {
        Utilisateur auteur = ev.getAuteur();
        String auteurNom = auteur != null
                ? ((auteur.getPrenom() != null ? auteur.getPrenom() : "") + " "
                        + (auteur.getNom() != null ? auteur.getNom() : "")).trim()
                : "";
        String role = "ENTREPRISE";
        if (auteur != null && auteur.getRole() != null) {
            role = auteur.getRole().toUpperCase();
        }
        return EchangeEvenementDto.builder()
                .id(ev.getId())
                .sujetId(ev.getSujet() != null ? ev.getSujet().getId() : null)
                .type(ev.getType())
                .contenu(ev.getContenu())
                .statutApres(ev.getStatutApres())
                .documentId(ev.getDocumentId())
                .auteurId(auteur != null ? auteur.getId() : null)
                .auteurNom(auteurNom)
                .auteurRole(role)
                .createdAt(ev.getCreatedAt() != null ? ev.getCreatedAt().toString() : null)
                .build();
    }

    private void seedSujetCreationEvents(Projet projet, Utilisateur auteur) {
        if (projet.getVolets() == null)
            return;
        for (Volet volet : projet.getVolets()) {
            if (volet.getEtapes() == null)
                continue;
            for (WorkflowEtape sujet : volet.getEtapes()) {
                appendEvenement(sujet, volet, projet, auteur, "SUJET_CREE",
                        "Création de l'étape « " + sujet.getNom() + " »", "EN_COURS", null);
            }
        }
    }

    public void appendEvenement(WorkflowEtape sujet, Volet volet, Projet projet, Utilisateur auteur,
            String type, String contenu, String statutApres, Long documentId) {
        EchangeEvenement event = EchangeEvenement.builder()
                .sujet(sujet)
                .volet(volet)
                .projet(projet)
                .auteur(auteur)
                .type(type)
                .contenu(contenu)
                .statutApres(statutApres)
                .documentId(documentId)
                .build();
        echangeEvenementRepository.save(event);
    }

    private String defaultEventMessage(String type, String sujetNom) {
        return switch (type) {
            case "SOUMIS_VALIDATION" -> "L'étape « " + sujetNom + " » a été soumise à validation.";
            case "VALIDE" -> "L'étape « " + sujetNom + " » a été validée.";
            case "REOUVERTURE" -> "L'étape « " + sujetNom + " » a été rouverte.";
            default -> "Mise à jour de l'étape « " + sujetNom + " ».";
        };
    }

    private String normalizeProjectStatut(String raw) {
        if (raw == null || raw.isBlank())
            return "ACTIF";
        String s = raw.trim().toUpperCase()
                .replace("É", "E")
                .replace(" ", "_")
                .replace("-", "_");
        if (s.contains("PAUSE"))
            return "EN_PAUSE";
        if (s.contains("ARCHIV") || s.contains("CLOTUR") || s.contains("TERMIN"))
            return "ARCHIVE";
        return "ACTIF";
    }

    private String normalizeSujetStatut(String raw) {
        if (raw == null || raw.isBlank())
            return "EN_COURS";
        String s = raw.trim().toUpperCase();
        if ("APPROUVE".equals(s) || "CLOTURE".equals(s))
            return "VALIDEE";
        if ("REFUSE".equals(s) || "REFUSEE".equals(s) || "REJETEE".equals(s))
            return "REFUSEE";
        return s;
    }

    private boolean isClosed(String statut) {
        String s = normalizeSujetStatut(statut);
        return "VALIDEE".equals(s) || "REFUSEE".equals(s);
    }

    private boolean isEntreprise(Utilisateur user) {
        return user != null && "ENTREPRISE".equalsIgnoreCase(user.getRole());
    }

    private boolean stepAllows(WorkflowEtape step, String action) {
        String configured = step.getActionsPossibles();
        if (configured == null || configured.isBlank()) return true;
        return Arrays.stream(configured.toUpperCase().split(","))
                .map(String::trim)
                .map(value -> "MODIFIER".equals(value) ? "DEMANDER_MODIFICATION" : "REFUSER".equals(value) ? "REJETER" : value)
                .anyMatch(value -> value.equals(action));
    }

    private void verifyEnterpriseOnly(Utilisateur currentUser) {
        if (!isEntreprise(currentUser)) {
            throw new SecurityException("Seul l'entreprise peut modifier le statut global du projet.");
        }
    }

    private void unlockNextStep(Volet volet, WorkflowEtape etape) {
        List<WorkflowEtape> allVoletSteps = etape.getWorkflowInstance() == null
                ? workflowEtapeRepository.findByVoletIdOrderByOrdreAsc(volet.getId())
                : workflowEtapeRepository.findByWorkflowInstanceIdOrderByOrdreAsc(etape.getWorkflowInstance().getId());
        for (WorkflowEtape nextCandidate : allVoletSteps) {
            if (nextCandidate.getOrdre() > etape.getOrdre() && !"VALIDEE".equalsIgnoreCase(nextCandidate.getStatut())) {
                if ("EN_ATTENTE".equalsIgnoreCase(nextCandidate.getStatut())
                        || "A_VENIR".equalsIgnoreCase(nextCandidate.getStatut())) {
                    nextCandidate.setStatut(activeStatusForRole(nextCandidate.getRoleAutorise()));
                    workflowEtapeRepository.save(nextCandidate);
                }
                break;
            }
        }
    }

    private boolean canValidateSujet(WorkflowEtape etape, Utilisateur user) {
        if (user == null)
            return false;
        String stepStatus = normalizeSujetStatut(etape.getStatut());
        if (!List.of("EN_COURS", "EN_ATTENTE_VALIDATION").contains(stepStatus)) return false;
        if (!isEntreprise(user) && !"EN_ATTENTE_VALIDATION".equals(stepStatus)) return false;
        String roleAut = etape.getRoleAutorise() != null ? etape.getRoleAutorise().toUpperCase() : "ENTREPRISE";
        String userRole = user.getRole() != null ? user.getRole().toUpperCase() : "ENTREPRISE";

        if (roleAut.contains("DOUBLE")) {
            // Entreprise valide la composante Entreprise (si pas déjà fait)
            if (isEntreprise(user)) {
                return !Boolean.TRUE.equals(etape.getValideParEntreprise());
            }
            // Client valide la composante Client sur le volet Client (si pas déjà fait)
            if ("CLIENT".equals(userRole) && "CLIENT".equalsIgnoreCase(etape.getVolet().getType())) {
                return !Boolean.TRUE.equals(etape.getValideParTiers());
            }
            // Partenaire valide la composante Partenaire sur le volet Partenaire (si pas
            // déjà fait)
            if ("PARTENAIRE".equals(userRole) && "PARTENAIRE".equalsIgnoreCase(etape.getVolet().getType())) {
                return !Boolean.TRUE.equals(etape.getValideParTiers());
            }
            return false;
        }

        if (isEntreprise(user)) {
            return roleAut.contains("ENTREPRISE") || (!roleAut.contains("CLIENT") && !roleAut.contains("PARTENAIRE"));
        }
        if ("CLIENT".equals(userRole)) {
            return roleAut.contains("CLIENT");
        }
        if ("PARTENAIRE".equals(userRole)) {
            return roleAut.contains("PARTENAIRE");
        }
        return roleAut.equalsIgnoreCase(userRole);
    }

    public void verifyVoletAccess(Volet volet, Utilisateur currentUser) {
        if (volet == null || volet.getProjet() == null) {
            throw new SecurityException("Volet introuvable ou invalide.");
        }
        verifyAccess(volet.getProjet(), currentUser);
        String role = currentUser.getRole() != null ? currentUser.getRole().toUpperCase() : "ENTREPRISE";
        if ("CLIENT".equals(role) && (!"CLIENT".equalsIgnoreCase(volet.getType())
                || !"ACTIF".equalsIgnoreCase(volet.getStatut()))) {
            throw new SecurityException("Vous n'avez pas accès à ce volet.");
        }
        if ("PARTENAIRE".equals(role)) {
            if (!"PARTENAIRE".equalsIgnoreCase(volet.getType())
                    || !"ACTIF".equalsIgnoreCase(volet.getStatut())
                    || volet.getPartenaire() == null
                    || !volet.getPartenaire().getId().equals(currentUser.getId())) {
                throw new SecurityException("Vous n'avez pas accès à ce volet.");
            }
        }
    }

    private void verifyVoletParticipant(Volet volet, Utilisateur currentUser) {
        verifyVoletAccess(volet, currentUser);
        if (!"ACTIF".equalsIgnoreCase(volet.getStatut())) {
            throw new SecurityException("Ce volet est fermé; son accès est en lecture seule.");
        }
    }

    public String suggestNextCode(Utilisateur currentUser) {
        if (currentUser == null || currentUser.getEntreprise() == null) {
            throw new IllegalStateException("Entreprise introuvable pour l'utilisateur courant.");
        }
        return generateNextCode(currentUser.getEntreprise().getId());
    }

    private String resolveUniqueProjectCode(Long entrepriseId, String requested) {
        if (requested != null && !requested.isBlank()) {
            String code = requested.trim();
            if (projetRepository.existsByEntrepriseIdAndCode(entrepriseId, code)) {
                throw new IllegalArgumentException("Ce code projet est déjà utilisé : " + code);
            }
            return code;
        }
        return generateNextCode(entrepriseId);
    }

    private String generateNextCode(Long entrepriseId) {
        List<String> codes = projetRepository.findCodesByEntrepriseId(entrepriseId);
        int max = 0;
        Pattern pattern = Pattern.compile("(?i)^PRJ-(\\d+)$");
        for (String existing : codes) {
            if (existing == null)
                continue;
            Matcher matcher = pattern.matcher(existing.trim());
            if (matcher.matches()) {
                try {
                    max = Math.max(max, Integer.parseInt(matcher.group(1)));
                } catch (NumberFormatException ignored) {
                    // ignore codes that are not numeric suffixes
                }
            }
        }
        int next = max + 1;
        String candidate;
        do {
            candidate = String.format("PRJ-%03d", next++);
        } while (projetRepository.existsByEntrepriseIdAndCode(entrepriseId, candidate));
        return candidate;
    }

    private String normalizeRole(String validateur, String roleAutorise, String defaultRole) {
        String combined = ((validateur != null ? validateur : "") + " " + (roleAutorise != null ? roleAutorise : ""))
                .trim().toUpperCase();
        if (combined.contains("DOUBLE"))
            return "DOUBLE_VALIDATION";
        if (combined.contains("CLIENT"))
            return "CLIENT";
        if (combined.contains("PARTENAIRE"))
            return "PARTENAIRE";
        if (combined.contains("ENTREPRISE"))
            return "ENTREPRISE";
        return defaultRole;
    }

    private String activeStatusForRole(String role) {
        String normalized = role == null ? "" : role.toUpperCase();
        return normalized.contains("CLIENT") || normalized.contains("PARTENAIRE") || normalized.contains("DOUBLE")
                ? "EN_ATTENTE_VALIDATION" : "EN_COURS";
    }

    public void verifyAccess(Projet projet, Utilisateur currentUser) {
        if (currentUser == null) {
            throw new SecurityException("Utilisateur non authentifié.");
        }
        String role = currentUser.getRole() != null ? currentUser.getRole().toUpperCase() : "ENTREPRISE";
        if (currentUser.getEntreprise() == null || projet.getEntreprise() == null
                || !projet.getEntreprise().getId().equals(currentUser.getEntreprise().getId())) {
            throw new SecurityException("Ce projet n'appartient pas à votre entreprise.");
        }

        if ("CLIENT".equals(role)) {
            boolean clientVoletActif = projet.getVolets() != null && projet.getVolets().stream()
                    .anyMatch(v -> "CLIENT".equalsIgnoreCase(v.getType()) && "ACTIF".equalsIgnoreCase(v.getStatut()));
            if (projet.getClient() == null || !projet.getClient().getId().equals(currentUser.getId()) || !clientVoletActif) {
                throw new SecurityException("Accès non autorisé à ce projet.");
            }
        } else if ("PARTENAIRE".equals(role)) {
            boolean isPartnerInProject = projet.getVolets() != null && projet.getVolets().stream()
                    .anyMatch(v -> "PARTENAIRE".equalsIgnoreCase(v.getType())
                            && "ACTIF".equalsIgnoreCase(v.getStatut())
                            && v.getPartenaire() != null && v.getPartenaire().getId().equals(currentUser.getId()));
            if (!isPartnerInProject) {
                throw new SecurityException("Accès non autorisé à ce projet.");
            }
        } else {
            // Entreprise
            if ("MANAGER".equalsIgnoreCase(currentUser.getProfil())) {
                if (!isAssignedManager(projet, currentUser.getId())) {
                    throw new SecurityException("Accès non autorisé à ce projet (vous n'êtes pas assigné).");
                }
            }
        }
    }

    private boolean isAssignedManager(Projet projet, Long managerId) {
        return projet.hasManager(managerId);
    }

    // ══════════════════════════════════════════════════════════════════════════
    // INTÉGRATION N8N — Notification webhook
    // ══════════════════════════════════════════════════════════════════════════

    /**
     * Envoie un événement JSON à n8n via un webhook HTTP POST.
     * Si l'URL n8n est vide ou si n8n est hors ligne, l'erreur est simplement
     * loguée en WARN — la transaction principale n'est JAMAIS annulée.
     *
     * @param event   nom de l'événement (ex: "project-created")
     * @param payload données à envoyer en JSON
     */
    private void notifyN8n(String event, Object payload) {
        if (n8nWebhookUrl == null || n8nWebhookUrl.isBlank()) {
            log.debug("[n8n] URL non configurée — notification '{}' ignorée.", event);
            return;
        }
        try {
            String baseUrl = n8nWebhookUrl.replaceAll("/$", "");
            String url = baseUrl + "/" + event;
            try {
                new RestTemplate().postForObject(url, payload, String.class);
                log.info("[n8n] Notification '{}' envoyée avec succès sur {}", event, url);
            } catch (Exception e) {
                // Si le workflow n'est pas encore publié, n8n écoute sur /webhook-test/
                if (baseUrl.endsWith("/webhook")) {
                    String testUrl = baseUrl.replaceFirst("/webhook$", "/webhook-test") + "/" + event;
                    new RestTemplate().postForObject(testUrl, payload, String.class);
                    log.info("[n8n] Notification '{}' envoyée sur l'URL de test {}", event, testUrl);
                } else {
                    throw e;
                }
            }
        } catch (Exception ex) {
            log.warn("[n8n] Échec notification '{}' (n8n hors ligne ou non en écoute) : {}", event, ex.getMessage());
        }
    }
}
