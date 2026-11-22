package com.spring.backend.service;

import com.spring.backend.dto.demande.CreateDemandeRequest;
import com.spring.backend.dto.demande.DemandeConversionRequest;
import com.spring.backend.dto.demande.DemandeResponse;
import com.spring.backend.dto.demande.PlanifierReunionDemandeRequest;
import com.spring.backend.dto.demande.UpdateDemandeStatusRequest;
import com.spring.backend.dto.project.ProjectCreateRequest;
import com.spring.backend.dto.project.ProjectResponseDto;
import com.spring.backend.entity.DemandeProjet;
import com.spring.backend.entity.DemandePieceJointe;
import com.spring.backend.entity.Projet;
import com.spring.backend.entity.Reunion;
import com.spring.backend.entity.ReunionParticipant;
import com.spring.backend.entity.ReunionParticipantId;
import com.spring.backend.entity.Tache;
import com.spring.backend.entity.Utilisateur;
import com.spring.backend.entity.Volet;
import com.spring.backend.repository.DemandeProjetRepository;
import com.spring.backend.repository.DemandePieceJointeRepository;
import com.spring.backend.repository.ProjetRepository;
import com.spring.backend.repository.ReunionParticipantRepository;
import com.spring.backend.repository.ReunionRepository;
import com.spring.backend.repository.VoletRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;
import java.net.URI;

@Service
@RequiredArgsConstructor
@Slf4j
public class DemandeService {

    @Value("${app.time-zone:Africa/Casablanca}")
    private String appTimeZone;

    private static final Set<String> STATUTS = Set.of(
            "EN_ATTENTE", "ACCEPTEE", "REFUSEE", "REUNION_PLANIFIEE", "CONVERTIE_EN_PROJET");

    private final DemandeProjetRepository demandeProjetRepository;
    private final DemandePieceJointeRepository demandePieceJointeRepository;
    private final ReunionRepository reunionRepository;
    private final ReunionParticipantRepository reunionParticipantRepository;
    private final ProjetRepository projetRepository;
    private final VoletRepository voletRepository;
    private final ProjectService projectService;
    private final JournalAuditService journalAuditService;
    private final DocumentService documentService;

    @Transactional
    public DemandeResponse create(Utilisateur currentUser, CreateDemandeRequest request) {
        if (currentUser == null || currentUser.getEntreprise() == null) {
            throw new IllegalArgumentException("Authentification requise.");
        }
        if (!"CLIENT".equalsIgnoreCase(currentUser.getRole())) {
            throw new SecurityException("Seuls les clients peuvent soumettre une demande de projet.");
        }
        if (request.getTitre() == null || request.getTitre().trim().isBlank()) {
            throw new IllegalArgumentException("L'intitulé de la demande est obligatoire.");
        }

        String type = request.getType() != null ? request.getType().trim().toUpperCase() : "NOUVEAU_PROJET";
        if (!"NOUVEAU_PROJET".equals(type) && !"EVOLUTION".equals(type)) {
            throw new IllegalArgumentException("Type de demande invalide. Utilisez NOUVEAU_PROJET ou EVOLUTION.");
        }

        Projet projet = null;
        if ("EVOLUTION".equals(type)) {
            if (request.getProjetId() == null) {
                throw new IllegalArgumentException("Le projet est obligatoire pour une demande d'évolution.");
            }
            projet = projetRepository.findById(request.getProjetId())
                    .orElseThrow(() -> new IllegalArgumentException("Projet introuvable."));
            if (projet.getClient() == null || !projet.getClient().getId().equals(currentUser.getId())) {
                throw new SecurityException("Ce projet ne vous est pas rattaché.");
            }
        }

        DemandeProjet demande = DemandeProjet.builder()
                .entreprise(currentUser.getEntreprise())
                .client(currentUser)
                .titre(request.getTitre().trim())
                .description(request.getDescription() != null ? request.getDescription().trim() : null)
                .besoin(request.getBesoin() != null ? request.getBesoin().trim() : null)
                .echeanceSouhaitee(request.getEcheanceSouhaitee())
                .type(type)
                .projet(projet)
                .statut("EN_ATTENTE")
                .build();

        return toResponse(demandeProjetRepository.save(demande));
    }

    @Transactional(readOnly = true)
    public List<DemandeResponse> list(Utilisateur currentUser) {
        return list(currentUser, null, null);
    }

    /**
     * Liste les demandes visibles par l'utilisateur courant.
     *
     * @param projectId optionnel : restreint la liste à un projet donné (filtre
     *                  « Sélectionner un projet »). Pour un manager, le projet
     *                  doit lui être assigné ; pour l'admin, il ouvre l'accès à
     *                  toutes les demandes du projet.
     */
    @Transactional(readOnly = true)
    public List<DemandeResponse> list(Utilisateur currentUser, Long projectId) {
        return list(currentUser, projectId, null);
    }

    @Transactional(readOnly = true)
    public List<DemandeResponse> list(Utilisateur currentUser, Long projectId, String requestedType) {
        if (currentUser == null || currentUser.getEntreprise() == null) {
            throw new IllegalArgumentException("Authentification requise.");
        }
        Long entrepriseId = currentUser.getEntreprise().getId();
        String role = currentUser.getRole() != null ? currentUser.getRole().toUpperCase() : "";
        String profil = currentUser.getProfil() != null ? currentUser.getProfil().toUpperCase() : "";

        List<DemandeProjet> demandes;
        if ("CLIENT".equals(role)) {
            demandes = demandeProjetRepository.findByClientIdOrderByCreatedAtDesc(currentUser.getId());
            if (projectId != null) {
                demandes = demandes.stream()
                        .filter(d -> d.getProjet() != null && projectId.equals(d.getProjet().getId()))
                        .collect(Collectors.toList());
            }
        } else if ("PARTENAIRE".equals(role)) {
            throw new SecurityException("Accès non autorisé.");
        } else if (!"ENTREPRISE".equals(role) || !("MANAGER".equals(profil) || "ADMIN".equals(profil))) {
            throw new SecurityException("Accès réservé à un administrateur ou un manager.");
        } else if ("MANAGER".equals(profil)) {
            if (projectId != null) {
                // Le manager ne peut consulter que les demandes d'un projet qui lui est assigné.
                Projet projet = projetRepository.findById(projectId)
                        .orElseThrow(() -> new IllegalArgumentException("Projet introuvable."));
                if (projet.getManager() == null || !projet.getManager().getId().equals(currentUser.getId())) {
                    throw new SecurityException("Ce projet ne vous est pas assigné.");
                }
                demandes = demandeProjetRepository
                        .findByProjetIdAndEntrepriseIdOrderByCreatedAtDesc(projectId, entrepriseId).stream()
                        .filter(d -> "EVOLUTION".equalsIgnoreCase(d.getType()))
                        .collect(Collectors.toList());
            } else {
                // Par défaut : uniquement les demandes d'évolution rattachées à ses projets.
                demandes = demandeProjetRepository.findByEntrepriseIdOrderByCreatedAtDesc(entrepriseId).stream()
                        .filter(d -> "EVOLUTION".equalsIgnoreCase(d.getType()))
                        .filter(d -> d.getProjet() != null && d.getProjet().getManager() != null
                                && d.getProjet().getManager().getId().equals(currentUser.getId()))
                        .collect(Collectors.toList());
            }
        } else {
            // ADMIN
            if (projectId != null) {
                // Filtre projet : toutes les demandes du projet, restreintes à l'entreprise.
                demandes = demandeProjetRepository
                        .findByProjetIdAndEntrepriseIdOrderByCreatedAtDesc(projectId, entrepriseId);
            } else {
                demandes = demandeProjetRepository.findByEntrepriseIdOrderByCreatedAtDesc(entrepriseId);
                if (requestedType == null || requestedType.isBlank()) {
                    demandes = demandes.stream().filter(this::concerneDirectementAdmin).collect(Collectors.toList());
                }
            }
        }

        String typeFilter = requestedType == null ? "" : requestedType.trim().toUpperCase();
        return demandes.stream()
                .filter(d -> typeFilter.isEmpty() || "TOUS".equals(typeFilter)
                        || (d.getType() != null ? d.getType().toUpperCase() : "NOUVEAU_PROJET").equals(typeFilter))
                .map(this::toResponse).collect(Collectors.toList());
    }

    private boolean concerneDirectementAdmin(DemandeProjet demande) {
        return "NOUVEAU_PROJET".equalsIgnoreCase(
                demande.getType() == null ? "NOUVEAU_PROJET" : demande.getType());
    }

    @Transactional
    public DemandeResponse updateStatut(Utilisateur currentUser, Long id, UpdateDemandeStatusRequest request) {
        if (currentUser == null || currentUser.getEntreprise() == null) {
            throw new IllegalArgumentException("Authentification requise.");
        }
        DemandeProjet demande = demandeProjetRepository
                .findByIdAndEntrepriseId(id, currentUser.getEntreprise().getId())
                .orElseThrow(() -> new DemandeNotFoundException("Demande introuvable."));
        verifyDemandeActionRight(currentUser, demande);

        String statut = request.getStatut() != null ? request.getStatut().trim().toUpperCase() : "";
        if (!STATUTS.contains(statut)) {
            throw new IllegalArgumentException("Statut invalide. Utilisez EN_ATTENTE, ACCEPTEE, REUNION_PLANIFIEE ou REFUSEE.");
        }

        if ("REFUSEE".equals(statut)) {
            if (request.getCommentaire() == null || request.getCommentaire().trim().isBlank()) {
                throw new IllegalArgumentException("Le motif du refus est obligatoire pour rejeter une demande.");
            }
        }

        demande.setStatut(statut);
        if (request.getCommentaire() != null) {
            demande.setCommentaire(request.getCommentaire().trim());
        }
        return toResponse(demandeProjetRepository.save(demande));
    }

    @Transactional
    public DemandeResponse planifierReunion(Utilisateur currentUser, Long id, PlanifierReunionDemandeRequest request) {
        if (currentUser == null || currentUser.getEntreprise() == null) {
            throw new IllegalArgumentException("Authentification requise.");
        }
        String role = currentUser.getRole() != null ? currentUser.getRole().toUpperCase() : "";
        if ("CLIENT".equals(role) || "PARTENAIRE".equals(role)) {
            throw new SecurityException("Accès réservé à l'équipe CBE.");
        }

        DemandeProjet demande = demandeProjetRepository
                .findByIdAndEntrepriseId(id, currentUser.getEntreprise().getId())
                .orElseThrow(() -> new DemandeNotFoundException("Demande introuvable."));
        verifyDemandeActionRight(currentUser, demande);

        if (request.getTitre() == null || request.getTitre().trim().isBlank()) {
            throw new IllegalArgumentException("Le titre de la réunion est obligatoire.");
        }
        if (request.getDateDebut() == null) {
            throw new IllegalArgumentException("La date et heure de début sont obligatoires.");
        }

        ZoneId meetingZone = resolveRequestTimeZone(request.getTimeZone(), request.getTimeZoneOffsetMinutes());
        LocalDateTime nowInMeetingZone = LocalDateTime.now(meetingZone).withSecond(0).withNano(0);
        if (request.getDateDebut().isBefore(nowInMeetingZone)) {
            log.warn("Début de réunion de demande refusé: dateDebut={}, fuseau={}, décalage appareil={} min, heure de référence={}",
                    request.getDateDebut(), meetingZone, request.getTimeZoneOffsetMinutes(), nowInMeetingZone);
            throw new IllegalArgumentException("L'heure de début est déjà passée.");
        }

        LocalDateTime dateFin = request.getDateFin() != null ? request.getDateFin() : request.getDateDebut().plusMinutes(60);
        if (!dateFin.isAfter(request.getDateDebut())) throw new IllegalArgumentException("La fin doit être postérieure au début.");
        String meetingType = request.getType() == null ? "EN_LIGNE" : request.getType().trim().toUpperCase();
        if ("CONFERENCE".equals(meetingType)) meetingType = "EN_LIGNE";
        if ("PRESENTIELLE".equals(meetingType)) meetingType = "PRESENTIEL";
        if (!Set.of("EN_LIGNE", "PRESENTIEL").contains(meetingType)) throw new IllegalArgumentException("Format de réunion invalide.");
        String meetingLink = request.getLienVisio() == null ? null : request.getLienVisio().trim();
        if ("EN_LIGNE".equals(meetingType)) {
            try { URI uri = URI.create(meetingLink == null ? "" : meetingLink); if (!Set.of("http", "https").contains(uri.getScheme()) || uri.getHost() == null) throw new IllegalArgumentException(); }
            catch (Exception ex) { throw new IllegalArgumentException("Saisissez une URL http ou https valide pour la visioconférence."); }
        } else if (request.getLieuNom() == null || request.getLieuNom().isBlank() || request.getLieuAdresse() == null || request.getLieuAdresse().isBlank() || request.getLieuVille() == null || request.getLieuVille().isBlank()) {
            throw new IllegalArgumentException("Le lieu, l'adresse et la ville sont obligatoires pour une réunion présentielle.");
        }
        if ("PRESENTIEL".equals(meetingType)) {
            if ((request.getLieuLatitude() == null) != (request.getLieuLongitude() == null)) {
                throw new IllegalArgumentException("La latitude et la longitude doivent être renseignées ensemble.");
            }
            if (request.getLieuLatitude() != null && (request.getLieuLatitude() < -90 || request.getLieuLatitude() > 90 || request.getLieuLongitude() < -180 || request.getLieuLongitude() > 180)) {
                throw new IllegalArgumentException("Les coordonnées du lieu ne sont pas valides.");
            }
        }

        Projet projet = demande.getProjet();
        if (demande.getType() != null && "EVOLUTION".equalsIgnoreCase(demande.getType())) {
            if (projet == null || (request.getProjetId() != null && !request.getProjetId().equals(projet.getId()))) throw new IllegalArgumentException("Le projet de la demande est introuvable.");
            if (Set.of("CLOTURE", "TERMINE", "ARCHIVE").contains(Optional.ofNullable(projet.getStatut()).orElse("").toUpperCase())) throw new IllegalArgumentException("Le projet est clôturé.");
        } else if (request.getProjetId() != null || request.getVoletId() != null) {
            throw new IllegalArgumentException("Une demande de nouveau projet ne peut pas sélectionner de projet ou de volet.");
        }
        Volet volet = null;
        if (projet != null) {
            volet = request.getVoletId() != null
                    ? voletRepository.findById(request.getVoletId()).orElseThrow(() -> new IllegalArgumentException("Volet introuvable."))
                    : voletRepository.findByProjetIdAndType(projet.getId(), "CLIENT").orElseThrow(() -> new IllegalArgumentException("Volet client introuvable."));
            if (volet.getProjet() == null || !projet.getId().equals(volet.getProjet().getId()) || !"CLIENT".equalsIgnoreCase(volet.getType()) || !"ACTIF".equalsIgnoreCase(volet.getStatut())) throw new IllegalArgumentException("Le volet client sélectionné n'est pas disponible pour cette demande.");
        }

        Reunion reunion = Reunion.builder()
                .demande(demande)
                .projet(projet)
                .volet(volet)
                .entreprise(demande.getEntreprise())
                .titre(request.getTitre().trim())
                .description(request.getDescription() != null ? request.getDescription().trim() : ("Cadrage suite à la demande: " + demande.getTitre()))
                .dateDebut(request.getDateDebut())
                .dateFin(dateFin)
                .timeZone(resolveRequestTimeZone(request.getTimeZone(), null).getId())
                .lienVisio(request.getLienVisio() != null ? request.getLienVisio().trim() : null)
                .type(meetingType)
                .lieuNom("PRESENTIEL".equals(meetingType) ? request.getLieuNom().trim() : null)
                .lieuAdresse("PRESENTIEL".equals(meetingType) ? request.getLieuAdresse().trim() : null)
                .lieuVille("PRESENTIEL".equals(meetingType) ? request.getLieuVille().trim() : null)
                .lieuComplement("PRESENTIEL".equals(meetingType) ? request.getLieuComplement() : null)
                .lieuLatitude("PRESENTIEL".equals(meetingType) ? request.getLieuLatitude() : null)
                .lieuLongitude("PRESENTIEL".equals(meetingType) ? request.getLieuLongitude() : null)
                .statut("PLANIFIEE")
                .auteur(currentUser)
                .participants(new ArrayList<>())
                .build();

        Reunion saved = reunionRepository.save(reunion);

        Set<Long> attendeeIds = new java.util.LinkedHashSet<>();
        if (demande.getClient() != null) attendeeIds.add(demande.getClient().getId());
        Utilisateur projectManager = projet == null ? null : (projet.getManager() != null ? projet.getManager() : (projet.getManagers().isEmpty() ? null : projet.getManagers().get(0)));
        if (projectManager != null) attendeeIds.add(projectManager.getId());
        if (projet == null) attendeeIds.add(currentUser.getId());
        if (request.getParticipantIds() != null) {
            Set<Long> allowedIds = new java.util.HashSet<>(attendeeIds);
            if (!allowedIds.containsAll(request.getParticipantIds())) throw new IllegalArgumentException("Un participant n'est pas rattaché à cette demande.");
            attendeeIds.clear(); attendeeIds.addAll(request.getParticipantIds());
        }
        for (Long attendeeId : attendeeIds) {
            Utilisateur attendee = demande.getClient() != null && attendeeId.equals(demande.getClient().getId()) ? demande.getClient()
                    : projectManager != null && attendeeId.equals(projectManager.getId()) ? projectManager
                    : currentUser.getId().equals(attendeeId) ? currentUser : null;
            if (attendee == null) continue;
            reunionParticipantRepository.save(ReunionParticipant.builder().id(new ReunionParticipantId(saved.getId(), attendeeId))
                    .reunion(saved).utilisateur(attendee).reponse(attendeeId.equals(currentUser.getId()) ? "ACCEPTE" : "EN_ATTENTE").build());
        }

        demande.setStatut("REUNION_PLANIFIEE");
        if (request.getDescription() != null && !request.getDescription().trim().isBlank()) {
            demande.setCommentaire(request.getDescription().trim());
        }
        DemandeProjet updated = demandeProjetRepository.save(demande);
        return toResponse(updated);
    }

    private ZoneId resolveRequestTimeZone(String requestedZone, Integer offsetMinutes) {
        if (offsetMinutes != null) {
            if (Math.abs(offsetMinutes) > 14 * 60) {
                throw new IllegalArgumentException("Le décalage horaire fourni est invalide.");
            }
            return ZoneOffset.ofTotalSeconds(-offsetMinutes * 60);
        }
        String zone = requestedZone == null || requestedZone.isBlank()
                ? (appTimeZone == null || appTimeZone.isBlank() ? "Africa/Casablanca" : appTimeZone)
                : requestedZone;
        try {
            return ZoneId.of(zone);
        } catch (java.time.DateTimeException e) {
            throw new IllegalArgumentException("Le fuseau horaire fourni est invalide.");
        }
    }

    /**
     * Convertit une demande « nouveau projet » acceptée en projet réel.
     * Réservé à l'équipe CBE (Admin / Manager). Réutilise la création de projet standard.
     */
    @Transactional
    public DemandeResponse convertir(Utilisateur currentUser, Long id, DemandeConversionRequest request) {
        if (request == null) {
            throw new IllegalArgumentException("Les paramètres de création du projet sont obligatoires.");
        }
        ProjectCreateRequest projectRequest = ProjectCreateRequest.builder()
                .nom(request.getNom() != null ? request.getNom() : request.getTitre())
                .code(request.getCode())
                .statut(request.getStatut())
                .description(request.getDescription())
                .dateDebut(request.getDateDebut())
                .dateFin(request.getDateFin())
                .dateEcheance(request.getDateEcheance())
                .clientId(request.getClientId())
                .managerIds(request.getManagerIds())
                .managerId(request.getManagerId())
                .partnerIds(request.getPartnerIds() != null ? request.getPartnerIds() : request.getPartenaireIds())
                .clientWorkflow(request.getClientWorkflow())
                .partnerWorkflows(request.getPartnerWorkflows())
                .clientWorkflowModeleId(request.getClientWorkflowModeleId())
                .partnerWorkflowModeleIds(request.getPartnerWorkflowModeleIds())
                .build();
        return convertirAvecProjet(currentUser, id, projectRequest);
    }

    @Transactional
    public DemandeResponse convertirAvecProjet(Utilisateur currentUser, Long id, ProjectCreateRequest request) {
        if (currentUser == null || currentUser.getEntreprise() == null) {
            throw new IllegalArgumentException("Authentification requise.");
        }
        String role = currentUser.getRole() != null ? currentUser.getRole().toUpperCase() : "";
        if ("CLIENT".equals(role) || "PARTENAIRE".equals(role)) {
            throw new SecurityException("La conversion d'une demande en projet est réservée à l'équipe CBE.");
        }

        DemandeProjet demande = demandeProjetRepository
                .findByIdAndEntrepriseId(id, currentUser.getEntreprise().getId())
                .orElseThrow(() -> new DemandeNotFoundException("Demande introuvable."));
        verifyDemandeActionRight(currentUser, demande);

        String type = demande.getType() != null ? demande.getType().toUpperCase() : "NOUVEAU_PROJET";
        if (!"NOUVEAU_PROJET".equals(type)) {
            throw new IllegalArgumentException("Seules les demandes de nouveau projet peuvent être converties.");
        }
        if (!"ACCEPTEE".equalsIgnoreCase(demande.getStatut())) {
            throw new IllegalArgumentException("Seule une demande acceptée peut être convertie en projet.");
        }
        if (demande.getProjetCree() != null) {
            throw new IllegalStateException("Cette demande a déjà été convertie en projet.");
        }

        if (request == null || ((request.getManagerIds() == null || request.getManagerIds().isEmpty())
                && request.getManagerId() == null)) {
            throw new IllegalArgumentException("Un manager responsable est obligatoire pour créer le projet.");
        }

        LocalDate dateDebut = request.getDateDebut() != null
                ? request.getDateDebut()
                : LocalDate.now(ZoneId.of(appTimeZone == null || appTimeZone.isBlank() ? "Africa/Casablanca" : appTimeZone));
        if (request.getDateEcheance() != null && request.getDateEcheance().isBefore(dateDebut)) {
            throw new IllegalArgumentException("L'échéance doit être supérieure ou égale à la date de début.");
        }

        String nom = request.getNom() != null && !request.getNom().trim().isBlank()
                ? request.getNom().trim()
                : demande.getTitre();
        String description = request.getDescription() != null
                ? request.getDescription()
                : demande.getDescription();

        ProjectCreateRequest projectRequest = ProjectCreateRequest.builder()
                .nom(nom)
                .description(description)
                .code(request.getCode())
                .statut(request.getStatut() != null ? request.getStatut() : "ACTIF")
                .dateDebut(dateDebut)
                .dateFin(request.getDateFin())
                .dateEcheance(request.getDateEcheance())
                .clientId(request.getClientId() != null ? request.getClientId() : demande.getClient().getId())
                .managerIds(request.getManagerIds() != null && !request.getManagerIds().isEmpty()
                        ? request.getManagerIds() : null)
                .managerId(request.getManagerIds() == null || request.getManagerIds().isEmpty()
                        ? request.getManagerId() : null)
                .partnerIds(request.getPartnerIds())
                .clientWorkflow(request.getClientWorkflow())
                .partnerWorkflows(request.getPartnerWorkflows())
                .clientWorkflowModeleId(request.getClientWorkflowModeleId())
                .partnerWorkflowModeleIds(request.getPartnerWorkflowModeleIds())
                .build();

        ProjectResponseDto created = projectService.createProject(projectRequest, currentUser);
        Projet projet = projetRepository.findById(created.getId())
                .orElseThrow(() -> new IllegalStateException("Projet créé introuvable."));

        copyDemandAttachments(projet, null, id);

        demande.setStatut("CONVERTIE_EN_PROJET");
        demande.setProjetCree(projet);
        DemandeProjet saved = demandeProjetRepository.save(demande);

        journalAuditService.logUserAction(currentUser, projet.getId(), null, "DEMANDE_CONVERTIE",
                "DEMANDE", saved.getId(), demande.getTitre());

        return toResponse(saved);
    }

    /**
     * Contrôle le droit d'agir sur une demande selon le rôle et le type :
     * un manager ne peut traiter que les évolutions rattachées à ses projets,
     * l'admin voit et agit sur tout.
     */
    private void verifyDemandeActionRight(Utilisateur user, DemandeProjet demande) {
        String role = user.getRole() != null ? user.getRole().toUpperCase() : "";
        String profil = user.getProfil() != null ? user.getProfil().toUpperCase() : "";
        if (!"ENTREPRISE".equals(role) || !("ADMIN".equals(profil) || "MANAGER".equals(profil))) {
            throw new SecurityException("Accès réservé à un administrateur ou un manager.");
        }
        if ("MANAGER".equals(profil)) {
            String type = demande.getType() != null ? demande.getType().toUpperCase() : "NOUVEAU_PROJET";
            if (!"EVOLUTION".equals(type)) {
                throw new SecurityException("Un manager ne peut traiter qu'une demande d'évolution.");
            }
            Projet projet = demande.getProjet();
            if (projet == null || projet.getManager() == null
                    || !projet.getManager().getId().equals(user.getId())) {
                throw new SecurityException(
                        "Cette demande ne concerne pas un projet qui vous est assigné.");
            }
        }
    }

    private DemandeResponse toResponse(DemandeProjet d) {
        Utilisateur client = d.getClient();
        String clientNom = client != null
                ? ((client.getPrenom() != null ? client.getPrenom() : "") + " "
                + (client.getNom() != null ? client.getNom() : "")).trim()
                : null;

        DemandeResponse.DemandeResponseBuilder builder = DemandeResponse.builder()
                .id(d.getId())
                .titre(d.getTitre())
                .description(d.getDescription())
                .besoin(d.getBesoin())
                .echeanceSouhaitee(d.getEcheanceSouhaitee())
                .statut(d.getTacheCreee() != null ? "ACCEPTEE" : d.getStatut())
                .type(d.getType() != null ? d.getType() : "NOUVEAU_PROJET")
                .commentaire(d.getCommentaire())
                .clientId(client != null ? client.getId() : null)
                .clientNom(clientNom)
                .clientEmail(client != null ? client.getEmail() : null)
                .clientEntreprise(client != null ? client.getRaisonSociale() : null)
                .createdAt(d.getCreatedAt())
                .updatedAt(d.getUpdatedAt());

        builder.piecesJointes(demandePieceJointeRepository.findByDemandeIdOrderByCreatedAtDesc(d.getId()).stream()
                .map(piece -> com.spring.backend.dto.demande.DemandePieceJointeResponse.builder()
                        .id(piece.getId()).nom(piece.getNomOriginal()).taille(piece.getTaille()).build())
                .toList());

        if (d.getProjetCree() != null) {
            builder.projetCreeId(d.getProjetCree().getId())
                    .projetCreeNom(d.getProjetCree().getNom())
                    .projetCreeCode(d.getProjetCree().getCode());
        }

        // Projet concerné (demande d'évolution)
        if (d.getProjet() != null) {
            builder.projetId(d.getProjet().getId())
                    .projetNom(d.getProjet().getNom())
                    .projetCode(d.getProjet().getCode());
        }

        List<Reunion> reunions = reunionRepository.findByDemandeIdOrderByDateDebutDesc(d.getId());
        if (!reunions.isEmpty()) {
            Reunion r = reunions.get(0);
            builder.reunionId(r.getId())
                    .reunionTitre(r.getTitre())
                    .reunionDateDebut(r.getDateDebut())
                    .reunionDateFin(r.getDateFin())
                    .reunionLien(r.getLienVisio())
                    .reunionType(r.getType());
        }

        return builder.build();
    }

    private void copyDemandAttachments(Projet projet, Tache tache, Long demandeId) {
        List<DemandePieceJointe> pieces = demandePieceJointeRepository.findByDemandeIdOrderByCreatedAtDesc(demandeId);
        try {
            documentService.copyDemandFilesToProject(pieces, projet, tache);
        } catch (IOException e) {
            throw new IllegalStateException("Impossible de rattacher les pièces jointes au projet ou à la tâche.", e);
        }
    }
}
