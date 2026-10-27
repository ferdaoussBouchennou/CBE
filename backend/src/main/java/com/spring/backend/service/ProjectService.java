package com.spring.backend.service;

import com.spring.backend.dto.project.*;
import com.spring.backend.entity.*;
import com.spring.backend.repository.*;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
public class ProjectService {

    private final ProjetRepository projetRepository;
    private final VoletRepository voletRepository;
    private final WorkflowEtapeRepository workflowEtapeRepository;
    private final UtilisateurRepository utilisateurRepository;

    private static final DateTimeFormatter DISPLAY_DATE_FORMAT = DateTimeFormatter.ofPattern("dd MMMM yyyy", Locale.FRENCH);

    /**
     * Crée un nouveau projet avec ses volets (Client et Partenaires) et ses étapes de workflow.
     */
    @Transactional
    public ProjectResponseDto createProject(ProjectCreateRequest request, Utilisateur currentUser) {
        if (!"ENTREPRISE".equalsIgnoreCase(currentUser.getRole())) {
            throw new SecurityException("Seuls les collaborateurs de l'entreprise peuvent créer un projet.");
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
        if (request.getManagerId() != null) {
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

        // 3. Génération du Code projet
        String code = request.getCode();
        if (code == null || code.isBlank()) {
            long count = projetRepository.countByEntrepriseId(entreprise.getId());
            code = String.format("PRJ-%03d", count + 1);
        }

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

        return mapToDto(saved);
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
            list = projetRepository.findByEntrepriseIdOrderByCreatedAtDesc(entrepriseId);
        }

        return list.stream().map(this::mapToDto).collect(Collectors.toList());
    }

    /**
     * Récupère un projet par son ID avec vérification des droits.
     */
    @Transactional(readOnly = true)
    public ProjectResponseDto getProjectById(Long id, Utilisateur currentUser) {
        Projet projet = projetRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Projet introuvable avec l'ID: " + id));

        verifyAccess(projet, currentUser);
        return mapToDto(projet);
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
        return mapToDto(saved);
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
        return mapStepToDto(saved);
    }

    /**
     * Récupère la liste des managers disponibles dans l'entreprise pour assignation.
     */
    @Transactional(readOnly = true)
    public List<Map<String, Object>> getAvailableManagers(Utilisateur currentUser) {
        if (currentUser.getEntreprise() == null) return Collections.emptyList();
        Long entId = currentUser.getEntreprise().getId();

        List<Utilisateur> managers = utilisateurRepository.findByEntrepriseIdAndRole(entId, "ENTREPRISE");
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

    // ────────────────────── Helpers de Mapping ──────────────────────

    private ProjectResponseDto mapToDto(Projet projet) {
        Utilisateur client = projet.getClient();
        Utilisateur manager = projet.getManager();

        String clientNom = "";
        String clientEntreprise = "";
        if (client != null) {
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

        if (projet.getVolets() != null) {
            for (Volet volet : projet.getVolets()) {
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
                .tachesCount(0)
                .messagesCount(0)
                .volets(voletDtos)
                .partenaires(partners)
                .createdAt(projet.getCreatedAt())
                .updatedAt(projet.getUpdatedAt())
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

    private String normalizeRole(String validateur, String roleAutorise, String defaultRole) {
        if (validateur != null && !validateur.isBlank()) {
            if ("Client".equalsIgnoreCase(validateur)) return "CLIENT";
            if ("Partenaire".equalsIgnoreCase(validateur)) return "PARTENAIRE";
            if ("Entreprise".equalsIgnoreCase(validateur)) return "ENTREPRISE";
        }
        if (roleAutorise != null && !roleAutorise.isBlank()) {
            return roleAutorise.toUpperCase();
        }
        return defaultRole;
    }

    private void verifyAccess(Projet projet, Utilisateur currentUser) {
        String role = currentUser.getRole() != null ? currentUser.getRole().toUpperCase() : "ENTREPRISE";

        if ("CLIENT".equals(role)) {
            if (!projet.getClient().getId().equals(currentUser.getId())) {
                throw new SecurityException("Accès non autorisé à ce projet.");
            }
        } else if ("PARTENAIRE".equals(role)) {
            boolean isPartnerInProject = projet.getVolets().stream()
                    .anyMatch(v -> v.getPartenaire() != null && v.getPartenaire().getId().equals(currentUser.getId()));
            if (!isPartnerInProject) {
                throw new SecurityException("Accès non autorisé à ce projet.");
            }
        } else {
            // Entreprise
            if (!projet.getEntreprise().getId().equals(currentUser.getEntreprise().getId())) {
                throw new SecurityException("Ce projet n'appartient pas à votre entreprise.");
            }
        }
    }
}
