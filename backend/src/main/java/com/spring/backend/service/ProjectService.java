package com.spring.backend.service;

import com.spring.backend.dto.project.*;
import com.spring.backend.entity.*;
import com.spring.backend.repository.*;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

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

    private final ProjetRepository projetRepository;
    private final VoletRepository voletRepository;
    private final WorkflowEtapeRepository workflowEtapeRepository;
    private final UtilisateurRepository utilisateurRepository;
    private final TacheRepository tacheRepository;
    private final PasswordEncoder passwordEncoder;
    private final JournalAuditService journalAuditService;

    private static final DateTimeFormatter DISPLAY_DATE_FORMAT = DateTimeFormatter.ofPattern("dd MMMM yyyy", Locale.FRENCH);

    /**
     * Crée un nouveau projet avec ses volets (Client et Partenaires) et ses étapes de workflow.
     */
    @Transactional
    public ProjectResponseDto createProject(ProjectCreateRequest request, Utilisateur currentUser) {
        if (!"ENTREPRISE".equalsIgnoreCase(currentUser.getRole())) {
            throw new SecurityException("Seuls les collaborateurs de l'entreprise (Admin ou Manager) peuvent créer un projet.");
        }

        Entreprise entreprise = currentUser.getEntreprise();
        if (entreprise == null) {
            throw new IllegalArgumentException("Entreprise introuvable pour l'utilisateur courant.");
        }

        // 1. Validation du Client
        Utilisateur client = utilisateurRepository.findByIdAndEntrepriseIdAndRole(
                request.getClientId(), entreprise.getId(), "CLIENT"
        ).orElseThrow(() -> new IllegalArgumentException("Client introuvable ou n'appartient pas à votre entreprise."));

        // 2. Validation du Manager
        Utilisateur manager = null;
        if ("MANAGER".equalsIgnoreCase(currentUser.getProfil())) {
            // Par défaut, le Manager créateur est assigné à son projet
            manager = currentUser;
        } else if (request.getManagerId() != null) {
            manager = utilisateurRepository.findByIdAndEntrepriseId(request.getManagerId(), entreprise.getId())
                    .orElse(null);
        }
        if (manager == null) {
            if ("MANAGER".equalsIgnoreCase(currentUser.getProfil())) {
                manager = currentUser;
            } else {
                List<Utilisateur> managers = utilisateurRepository.findByEntrepriseIdAndProfil(entreprise.getId(), "MANAGER");
                manager = managers.isEmpty() ? currentUser : managers.get(0);
            }
        }

        String code = resolveUniqueProjectCode(entreprise.getId(), request.getCode());

        // 4. Dates
        LocalDate dateDebut = request.getDateDebut() != null ? request.getDateDebut() : LocalDate.now();
        LocalDate dateFin = request.getDateFin() != null ? request.getDateFin() : request.getDateEcheance();

        // 5. Instanciation du Projet
        Projet projet = Projet.builder()
                .entreprise(entreprise)
                .manager(manager)
                .client(client)
                .nom(request.getNom().trim())
                .code(code)
                .description(request.getDescription())
                .statut(request.getStatut() != null && !request.getStatut().isBlank() ? request.getStatut() : "EN_COURS")
                .dateDebut(dateDebut)
                .dateFin(dateFin)
                .createdBy(currentUser)
                .build();

        // 6. Volet CLIENT (Obligatoire, RG-01)
        Volet voletClient = Volet.builder()
                .type("CLIENT")
                .statut("ACTIF")
                .build();

        List<StepDto> clientStepsInput = request.getClientWorkflow();
        if (clientStepsInput != null && !clientStepsInput.isEmpty()) {
            for (int i = 0; i < clientStepsInput.size(); i++) {
                StepDto stepDto = clientStepsInput.get(i);
                int order = i + 1;
                String role = normalizeRole(stepDto.getValidateur(), stepDto.getRoleAutorise(), "ENTREPRISE");
                WorkflowEtape etape = WorkflowEtape.builder()
                        .ordre(order)
                        .nom(stepDto.getNom() != null ? stepDto.getNom().trim() : "Étape " + order)
                        .roleAutorise(role)
                        .actionsPossibles(stepDto.getActionsPossibles() != null ? stepDto.getActionsPossibles() : "APPROUVER,REJETER")
                        .statut(order == 1 ? "EN_COURS" : "A_VENIR")
                        .conditionsPassage(stepDto.getConditionsPassage())
                        .build();
                voletClient.addEtape(etape);
            }
        } else {
            // Étapes par défaut pour le volet Client
            String[] defaultClientSteps = {"Cadrage", "Production", "Recette", "Validation"};
            for (int i = 0; i < defaultClientSteps.length; i++) {
                int order = i + 1;
                WorkflowEtape etape = WorkflowEtape.builder()
                        .ordre(order)
                        .nom(defaultClientSteps[i])
                        .roleAutorise("ENTREPRISE")
                        .actionsPossibles("APPROUVER,REJETER")
                        .statut(order == 1 ? "EN_COURS" : "A_VENIR")
                        .build();
                voletClient.addEtape(etape);
            }
        }
        projet.addVolet(voletClient);

        // 7. Volets PARTENAIRE (Optionnels)
        if (request.getPartnerIds() != null && !request.getPartnerIds().isEmpty()) {
            for (Long partnerId : request.getPartnerIds()) {
                Utilisateur partner = utilisateurRepository.findByIdAndEntrepriseIdAndRole(
                        partnerId, entreprise.getId(), "PARTENAIRE"
                ).orElse(null);

                if (partner != null) {
                    Volet voletPartenaire = Volet.builder()
                            .type("PARTENAIRE")
                            .partenaire(partner)
                            .statut("ACTIF")
                            .build();

                    List<StepDto> partnerStepsInput = request.getPartnerWorkflows() != null
                            ? request.getPartnerWorkflows().get(partnerId)
                            : null;

                    if (partnerStepsInput != null && !partnerStepsInput.isEmpty()) {
                        for (int i = 0; i < partnerStepsInput.size(); i++) {
                            StepDto stepDto = partnerStepsInput.get(i);
                            int order = i + 1;
                            String role = normalizeRole(stepDto.getValidateur(), stepDto.getRoleAutorise(), "ENTREPRISE");
                            WorkflowEtape etape = WorkflowEtape.builder()
                                    .ordre(order)
                                    .nom(stepDto.getNom() != null ? stepDto.getNom().trim() : "Étape " + order)
                                    .roleAutorise(role)
                                    .actionsPossibles(stepDto.getActionsPossibles() != null ? stepDto.getActionsPossibles() : "APPROUVER,REJETER")
                                    .statut(order == 1 ? "EN_COURS" : "A_VENIR")
                                    .conditionsPassage(stepDto.getConditionsPassage())
                                    .build();
                            voletPartenaire.addEtape(etape);
                        }
                    } else {
                        // Étapes par défaut pour le volet Partenaire
                        String[] defaultPartnerSteps = {"Brief", "Préparation", "Livraison", "Approbation"};
                        for (int i = 0; i < defaultPartnerSteps.length; i++) {
                            int order = i + 1;
                            WorkflowEtape etape = WorkflowEtape.builder()
                                    .ordre(order)
                                    .nom(defaultPartnerSteps[i])
                                    .roleAutorise(order == 4 ? "PARTENAIRE" : "ENTREPRISE")
                                    .actionsPossibles("APPROUVER,REJETER")
                                    .statut(order == 1 ? "EN_COURS" : "A_VENIR")
                                    .build();
                            voletPartenaire.addEtape(etape);
                        }
                    }
                    projet.addVolet(voletPartenaire);
                }
            }
        }

        // 8. Sauvegarde en cascade
        Projet saved = projetRepository.save(projet);
        log.info("Projet créé avec succès: ID={}, Code={}", saved.getId(), saved.getCode());
        journalAuditService.logUserAction(currentUser, saved.getId(), null, "PROJET_CREE", "PROJET",
                saved.getId(), saved.getNom());

        return mapToDto(saved, currentUser);
    }

    /**
     * Récupère la liste de tous les projets accessibles par l'utilisateur connecté.
     */
    @Transactional(readOnly = true)
    public List<ProjectResponseDto> getAllProjects(Utilisateur currentUser) {
        List<Projet> list;
        String role = currentUser.getRole() != null ? currentUser.getRole().toUpperCase() : "ENTREPRISE";

        if ("CLIENT".equals(role)) {
            list = projetRepository.findByClientIdOrderByCreatedAtDesc(currentUser.getId());
        } else if ("PARTENAIRE".equals(role)) {
            list = projetRepository.findByPartenaireId(currentUser.getId());
        } else {
            // Entreprise (Admin ou Manager)
            Long entrepriseId = currentUser.getEntreprise() != null ? currentUser.getEntreprise().getId() : null;
            if (entrepriseId == null) return Collections.emptyList();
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

        verifyAccess(projet, currentUser);
        projet.setStatut(newStatus);
        Projet saved = projetRepository.save(projet);
        journalAuditService.logUserAction(currentUser, saved.getId(), null, "PROJET_STATUT", "PROJET",
                saved.getId(), saved.getNom() + " -> " + newStatus);
        return mapToDto(saved, currentUser);
    }

    /**
     * Validation / Décision d'une étape de workflow et passage à l'étape suivante.
     */
    @Transactional
    public StepDto makeStepDecision(Long stepId, StepDecisionRequest request, Utilisateur currentUser) {
        WorkflowEtape etape = workflowEtapeRepository.findById(stepId)
                .orElseThrow(() -> new IllegalArgumentException("Étape de workflow introuvable avec l'ID: " + stepId));

        Volet volet = etape.getVolet();
        Projet projet = volet.getProjet();
        verifyAccess(projet, currentUser);
        if ("CLOTURE".equalsIgnoreCase(projet.getStatut()) || "TERMINE".equalsIgnoreCase(projet.getStatut())) {
            throw new IllegalStateException("Le projet est clôturé, aucune validation autorisée.");
        }

        String action = request.getAction().toUpperCase();
        etape.setDecisionAction(action);
        etape.setDecisionPar(currentUser);
        etape.setDecisionAt(LocalDateTime.now());
        etape.setDecisionCommentaire(request.getCommentaire());

        if ("APPROUVER".equals(action)) {
            etape.setStatut("VALIDEE");

            // Trouver l'étape suivante dans le même volet pour la passer à EN_COURS
            workflowEtapeRepository.findByVoletIdAndOrdre(volet.getId(), etape.getOrdre() + 1)
                    .ifPresent(nextStep -> {
                        if ("A_VENIR".equals(nextStep.getStatut())) {
                            nextStep.setStatut("EN_COURS");
                            workflowEtapeRepository.save(nextStep);
                        }
                    });
        } else if ("REJETER".equals(action)) {
            etape.setStatut("REJETEE");
        } else if ("MODIFIER".equals(action)) {
            etape.setStatut("EN_COURS");
        }

        WorkflowEtape saved = workflowEtapeRepository.save(etape);
        journalAuditService.logUserAction(currentUser, projet.getId(), volet.getId(), "WORKFLOW_DECISION", "WORKFLOW_ETAPE",
                saved.getId(), etape.getNom() + " → " + action);
        return mapStepToDto(saved);
    }

    /**
     * Récupère la liste des managers disponibles dans l'entreprise pour assignation.
     * Uniquement les utilisateurs ayant le profil MANAGER (et non ADMIN).
     */
    @Transactional(readOnly = true)
    public List<Map<String, Object>> getAvailableManagers(Utilisateur currentUser) {
        if (currentUser.getEntreprise() == null) return Collections.emptyList();
        Long entId = currentUser.getEntreprise().getId();

        List<Utilisateur> managers = utilisateurRepository.findByEntrepriseIdAndProfil(entId, "MANAGER");
        return managers.stream()
                .filter(u -> Boolean.TRUE.equals(u.getActif()))
                .map(u -> {
                    Map<String, Object> map = new HashMap<>();
                    map.put("id", u.getId());
                    map.put("nom", (u.getPrenom() + " " + u.getNom()).trim());
                    map.put("email", u.getEmail());
                    map.put("profil", u.getProfil());
                    return map;
                })
                .collect(Collectors.toList());
    }

    /**
     * Permet à l'administrateur de créer un compte Manager au sein de son entreprise.
     */
    @Transactional
    public Map<String, Object> createManager(CreateManagerRequest request, Utilisateur currentUser) {
        if (!"ENTREPRISE".equalsIgnoreCase(currentUser.getRole()) || !"ADMIN".equalsIgnoreCase(currentUser.getProfil())) {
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
     */
    @Transactional
    public TaskResponseDto createTask(Long projectId, Long voletId, TaskCreateRequest request, Utilisateur currentUser) {
        Projet projet = projetRepository.findById(projectId)
                .orElseThrow(() -> new IllegalArgumentException("Projet introuvable ID: " + projectId));
        verifyAccess(projet, currentUser);
        if ("CLIENT".equalsIgnoreCase(currentUser.getRole())) {
            throw new SecurityException("Les clients ne sont pas autorisés à créer des tâches directes.");
        }

        Volet volet = voletRepository.findById(voletId)
                .orElseThrow(() -> new IllegalArgumentException("Volet introuvable ID: " + voletId));
        if (!volet.getProjet().getId().equals(projectId)) {
            throw new IllegalArgumentException("Ce volet n'appartient pas à ce projet.");
        }

        Utilisateur responsable = currentUser;
        if (request.getResponsableId() != null) {
            responsable = utilisateurRepository.findById(request.getResponsableId()).orElse(currentUser);
        }

        Tache tache = Tache.builder()
                .projet(projet)
                .volet(volet)
                .titre(request.getTitre().trim())
                .description(request.getDescription())
                .statut(request.getStatut() != null ? request.getStatut() : "A_FAIRE")
                .priorite(request.getPriorite() != null ? request.getPriorite() : "NORMALE")
                .dateEcheance(request.getDateEcheance())
                .auteur(currentUser)
                .responsable(responsable)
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

        return tacheRepository.findByVoletIdOrderByCreatedAtDesc(voletId).stream()
                .map(this::mapTaskToDto)
                .collect(Collectors.toList());
    }

    /**
     * Met à jour le statut d'une tâche (A_FAIRE, EN_COURS, TERMINEE).
     */
    @Transactional
    public TaskResponseDto updateTaskStatus(Long taskId, String newStatus, Utilisateur currentUser) {
        Tache tache = tacheRepository.findById(taskId)
                .orElseThrow(() -> new IllegalArgumentException("Tâche introuvable ID: " + taskId));
        verifyAccess(tache.getProjet(), currentUser);
        if ("CLOTURE".equalsIgnoreCase(tache.getProjet().getStatut()) || "TERMINE".equalsIgnoreCase(tache.getProjet().getStatut())) {
            throw new IllegalStateException("Le projet est clôturé, modification impossible.");
        }

        tache.setStatut(newStatus);
        Tache saved = tacheRepository.save(tache);
        journalAuditService.logUserAction(currentUser,
                tache.getProjet() != null ? tache.getProjet().getId() : null, null,
                "TACHE_STATUT", "TACHE", saved.getId(), saved.getTitre() + " → " + newStatus);
        return mapTaskToDto(saved);
    }

    // ────────────────────── Helpers de Mapping ──────────────────────

    private ProjectResponseDto mapToDto(Projet projet) {
        return mapToDto(projet, null);
    }

    private ProjectResponseDto mapToDto(Projet projet, Utilisateur currentUser) {
        Utilisateur client = projet.getClient();
        Utilisateur manager = projet.getManager();

        String role = currentUser != null && currentUser.getRole() != null ? currentUser.getRole().toUpperCase() : "ENTREPRISE";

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
            if (clientNom.isEmpty()) clientNom = clientEntreprise;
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
        int totalProjectTasks = 0;

        if (projet.getVolets() != null) {
            for (Volet volet : projet.getVolets()) {
                // RG-06 Cloisonnement étanche inter-volets
                if ("PARTENAIRE".equals(role)) {
                    if (!"PARTENAIRE".equalsIgnoreCase(volet.getType())) continue;
                    if (volet.getPartenaire() == null || !volet.getPartenaire().getId().equals(currentUser.getId())) continue;
                } else if ("CLIENT".equals(role)) {
                    if (!"CLIENT".equalsIgnoreCase(volet.getType())) continue;
                }
                VoletDto vDto = VoletDto.builder()
                        .id(volet.getId())
                        .type(volet.getType())
                        .statut(volet.getStatut())
                        .build();

                if ("PARTENAIRE".equals(volet.getType()) && volet.getPartenaire() != null) {
                    Utilisateur p = volet.getPartenaire();
                    vDto.setPartenaireId(p.getId());
                    String pNom = p.getRaisonSociale() != null ? p.getRaisonSociale() : (p.getPrenom() + " " + p.getNom()).trim();
                    vDto.setPartenaireNom(pNom);

                    partners.add(PartnerSummaryDto.builder()
                            .id(p.getId())
                            .nom(pNom)
                            .raisonSociale(p.getRaisonSociale())
                            .email(p.getEmail())
                            .code(pNom.length() >= 2 ? pNom.substring(0, 2).toUpperCase() : "PA")
                            .build());
                }

                // Étapes
                List<StepDto> sDtos = new ArrayList<>();
                if (volet.getEtapes() != null) {
                    for (WorkflowEtape e : volet.getEtapes()) {
                        totalSteps++;
                        if ("VALIDEE".equalsIgnoreCase(e.getStatut())) {
                            validatedSteps++;
                        }
                        sDtos.add(mapStepToDto(e));
                    }
                }
                vDto.setEtapes(sDtos);

                // Tâches du volet
                List<Tache> tasks = tacheRepository.findByVoletIdOrderByCreatedAtDesc(volet.getId());
                List<TaskResponseDto> taskDtos = tasks.stream().map(this::mapTaskToDto).collect(Collectors.toList());
                vDto.setTaches(taskDtos);
                vDto.setTotalTasks(tasks.size());
                vDto.setCompletedTasks((int) tasks.stream().filter(t -> "TERMINEE".equalsIgnoreCase(t.getStatut())).count());
                vDto.setDocumentCount(0);
                totalProjectTasks += tasks.size();

                voletDtos.add(vDto);
            }
        }

        int avancement = totalSteps > 0 ? (int) Math.round(((double) validatedSteps / totalSteps) * 100) : 0;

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
                .managers(managerNom.isEmpty() ? Collections.emptyList() : List.of(managerNom))
                .tachesCount(totalProjectTasks)
                .messagesCount(0)
                .volets(voletDtos)
                .partenaires(currentUser != null && "CLIENT".equalsIgnoreCase(currentUser.getRole()) ? Collections.emptyList() : partners)
                .createdAt(projet.getCreatedAt())
                .updatedAt(projet.getUpdatedAt())
                .build();
    }

    private TaskResponseDto mapTaskToDto(Tache t) {
        String auteurNom = t.getAuteur() != null ? (t.getAuteur().getPrenom() + " " + t.getAuteur().getNom()).trim() : "";
        String respNom = t.getResponsable() != null ? (t.getResponsable().getPrenom() + " " + t.getResponsable().getNom()).trim() : "";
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
        String validator = "Entreprise";
        if ("CLIENT".equalsIgnoreCase(e.getRoleAutorise())) validator = "Client";
        if ("PARTENAIRE".equalsIgnoreCase(e.getRoleAutorise())) validator = "Partenaire";

        String decisionParNom = "";
        if (e.getDecisionPar() != null) {
            decisionParNom = (e.getDecisionPar().getPrenom() + " " + e.getDecisionPar().getNom()).trim();
        }

        return StepDto.builder()
                .id(e.getId())
                .ordre(e.getOrdre())
                .nom(e.getNom())
                .roleAutorise(e.getRoleAutorise())
                .validateur(validator)
                .conditionsPassage(e.getConditionsPassage())
                .actionsPossibles(e.getActionsPossibles())
                .statut(e.getStatut())
                .decisionAction(e.getDecisionAction())
                .decisionCommentaire(e.getDecisionCommentaire())
                .decisionParNom(decisionParNom)
                .decisionAt(e.getDecisionAt() != null ? e.getDecisionAt().toString() : null)
                .build();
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
            if (existing == null) continue;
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
        if (validateur != null && !validateur.isBlank()) {
            String v = validateur.trim();
            if (v.equalsIgnoreCase("Client") || v.equalsIgnoreCase("Validation client")) return "CLIENT";
            if (v.equalsIgnoreCase("Partenaire") || v.toLowerCase().contains("partenaire")) return "PARTENAIRE";
            if (v.equalsIgnoreCase("Entreprise")) return "ENTREPRISE";
        }
        if (roleAutorise != null && !roleAutorise.isBlank()) {
            return roleAutorise.toUpperCase();
        }
        return defaultRole;
    }

    public void verifyAccess(Projet projet, Utilisateur currentUser) {
        if (currentUser == null) {
            throw new SecurityException("Utilisateur non authentifié.");
        }
        String role = currentUser.getRole() != null ? currentUser.getRole().toUpperCase() : "ENTREPRISE";

        if ("CLIENT".equals(role)) {
            if (projet.getClient() == null || !projet.getClient().getId().equals(currentUser.getId())) {
                throw new SecurityException("Accès non autorisé à ce projet.");
            }
        } else if ("PARTENAIRE".equals(role)) {
            boolean isPartnerInProject = projet.getVolets() != null && projet.getVolets().stream()
                    .anyMatch(v -> v.getPartenaire() != null && v.getPartenaire().getId().equals(currentUser.getId()));
            if (!isPartnerInProject) {
                throw new SecurityException("Accès non autorisé à ce projet.");
            }
        } else {
            // Entreprise
            if (projet.getEntreprise() != null && currentUser.getEntreprise() != null
                    && !projet.getEntreprise().getId().equals(currentUser.getEntreprise().getId())) {
                throw new SecurityException("Ce projet n'appartient pas à votre entreprise.");
            }
            if ("MANAGER".equalsIgnoreCase(currentUser.getProfil())) {
                if (projet.getManager() == null || !projet.getManager().getId().equals(currentUser.getId())) {
                    throw new SecurityException("Accès non autorisé à ce projet (vous n'êtes pas assigné).");
                }
            }
        }
    }
}
