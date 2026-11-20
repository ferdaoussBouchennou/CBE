package com.spring.backend.service;

import com.spring.backend.dto.reunion.CreateReunionRequest;
import com.spring.backend.dto.reunion.ParticipantDto;
import com.spring.backend.dto.reunion.ReunionResponse;
import com.spring.backend.dto.reunion.UpdateReunionRequest;
import com.spring.backend.entity.*;
import com.spring.backend.repository.*;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
public class ReunionService {

    @Value("${app.time-zone:Africa/Casablanca}")
    private String appTimeZone;

    @Value("${app.frontend-url:http://localhost:5173}")
    private String frontendUrl;

    private final EmailService emailService;

    private final ReunionRepository reunionRepository;
    private final ReunionParticipantRepository reunionParticipantRepository;
    private final ProjetRepository projetRepository;
    private final VoletRepository voletRepository;
    private final UtilisateurRepository utilisateurRepository;
    private final JournalAuditService journalAuditService;

    // ──────────────────────────────────────────────────────────────────────────
    // CRÉATION D'UNE RÉUNION
    // ──────────────────────────────────────────────────────────────────────────
    @Transactional
    public ReunionResponse createReunion(Utilisateur currentUser, CreateReunionRequest req) {
        boolean clientOrganizer = currentUser != null && "CLIENT".equalsIgnoreCase(currentUser.getRole());
        boolean partnerOrganizer = currentUser != null && "PARTENAIRE".equalsIgnoreCase(currentUser.getRole());
        if (!clientOrganizer && !partnerOrganizer) {
            requireEntrepriseTeam(currentUser, "La planification de réunion est réservée aux membres autorisés du projet.");
        }

        if (req.getProjetId() == null) {
            throw new IllegalArgumentException("Le projet rattaché est obligatoire.");
        }

        Projet projet;
        if (clientOrganizer) {
            projet = projetRepository.findById(req.getProjetId())
                    .orElseThrow(() -> new IllegalArgumentException("Projet introuvable ou accès non autorisé."));
            if (projet.getClient() == null || !projet.getClient().getId().equals(currentUser.getId())) {
                throw new SecurityException("Vous ne pouvez planifier une réunion que sur votre propre projet.");
            }
        } else if (partnerOrganizer) {
            projet = projetRepository.findById(req.getProjetId())
                    .orElseThrow(() -> new IllegalArgumentException("Projet introuvable ou accès non autorisé."));
            verifyProjectMeetingAccess(currentUser, projet);
        } else {
            if (currentUser.getEntreprise() == null) throw new SecurityException("Entreprise introuvable pour cet utilisateur.");
            projet = projetRepository.findByIdAndEntrepriseId(req.getProjetId(), currentUser.getEntreprise().getId())
                    .orElseThrow(() -> new IllegalArgumentException("Projet introuvable ou accès non autorisé."));
        }

        if (isProjetCloture(projet)) {
            throw new IllegalStateException("Ce projet est clôturé ou archivé. Impossible d'y planifier de nouvelles réunions.");
        }

        // Règle : Manager limité aux projets qui lui sont assignés
        if ("MANAGER".equalsIgnoreCase(currentUser.getProfil())) {
            if (!projet.hasManager(currentUser.getId())) {
                throw new SecurityException("Accès non autorisé : vous n'êtes pas assigné à ce projet.");
            }
        }

        // Validation du volet
        Volet volet = null;
        if (clientOrganizer) {
            volet = voletRepository.findByProjetIdAndType(projet.getId(), "CLIENT")
                    .orElseThrow(() -> new IllegalArgumentException("Aucun volet client actif n'est disponible pour ce projet."));
            if (req.getVoletId() != null && !req.getVoletId().equals(volet.getId())) {
                throw new SecurityException("Un client ne peut planifier une réunion que sur son volet client.");
            }
        } else if (partnerOrganizer) {
            volet = voletRepository.findAllByProjetIdAndType(projet.getId(), "PARTENAIRE").stream()
                    .filter(candidate -> candidate.getPartenaire() != null
                            && candidate.getPartenaire().getId().equals(currentUser.getId()))
                    .findFirst()
                    .orElseThrow(() -> new SecurityException("Aucun volet partenaire ne vous est attribué dans ce projet."));
            if (!"ACTIF".equalsIgnoreCase(volet.getStatut())) {
                throw new IllegalArgumentException("Impossible de planifier une réunion dans un volet partenaire fermé.");
            }
            if (req.getVoletId() != null && !req.getVoletId().equals(volet.getId())) {
                throw new SecurityException("Vous ne pouvez planifier une réunion que dans votre propre volet partenaire.");
            }
        } else if (req.getVoletId() != null) {
            volet = voletRepository.findById(req.getVoletId())
                    .orElseThrow(() -> new IllegalArgumentException("Volet spécifié introuvable."));
            if (volet.getProjet() == null || !volet.getProjet().getId().equals(projet.getId())) {
                throw new IllegalArgumentException("Le volet sélectionné n'appartient pas à ce projet.");
            }
            if (!"ACTIF".equalsIgnoreCase(volet.getStatut())) {
                throw new IllegalArgumentException("Impossible de planifier une réunion dans un volet fermé.");
            }
        } else {
            String voletType = "PARTENAIRE".equalsIgnoreCase(req.getVoletType()) ? "PARTENAIRE" : "CLIENT";
            volet = voletRepository.findByProjetIdAndType(projet.getId(), voletType)
                    .orElse(voletRepository.findByProjetIdAndType(projet.getId(), "CLIENT")
                            .orElseThrow(() -> new IllegalArgumentException("Aucun volet client disponible pour ce projet.")));
        }

        if (isVoletFerme(volet)) {
            throw new IllegalStateException("Le volet sélectionné est fermé. Impossible d'y planifier une réunion.");
        }

        // Validation des dates
        if (req.getDateDebut() == null) {
            throw new IllegalArgumentException("La date et heure de début sont obligatoires.");
        }
        ZoneId meetingZone = resolveTimeZone(req.getTimeZone(), req.getTimeZoneOffsetMinutes());
        LocalDateTime nowInMeetingZone = nowInTimeZone(meetingZone);
        if (req.getDateDebut().isBefore(nowInMeetingZone)) {
            log.warn("Début de réunion refusé: dateDebut={}, fuseau={}, décalage appareil={} min, heure de référence={}",
                    req.getDateDebut(), meetingZone, req.getTimeZoneOffsetMinutes(), nowInMeetingZone);
            throw new IllegalArgumentException("L'heure de début est déjà passée.");
        }

        LocalDateTime dateFin = req.getDateFin();
        if (dateFin != null) {
            if (!dateFin.isAfter(req.getDateDebut())) {
                throw new IllegalArgumentException("L'heure de fin doit être postérieure à l'heure de début.");
            }
        } else {
            // Règle 4 : Si aucune heure de fin n'est saisie, la durée par défaut est d'une heure
            dateFin = req.getDateDebut().plusHours(1);
        }

        // Validation et normalisation du Type (EN_LIGNE ou PRESENTIEL)
        String type = normalizeType(req.getType());
        String lienVisio = null;
        String lieuNom = null;
        String lieuAdresse = null;
        String lieuVille = null;
        String lieuComplement = null;
        Double lieuLatitude = null;
        Double lieuLongitude = null;

        if ("EN_LIGNE".equals(type)) {
            if (req.getLienVisio() == null || req.getLienVisio().trim().isBlank()) {
                throw new IllegalArgumentException("Le lien de la réunion est obligatoire pour une réunion en ligne.");
            }
            lienVisio = req.getLienVisio().trim();
        } else {
            // PRESENTIEL : nom, adresse et ville obligatoires
            if (req.getLieuNom() == null || req.getLieuNom().trim().isBlank()) {
                throw new IllegalArgumentException("Le nom du lieu ou de la salle est obligatoire pour une réunion en présentiel.");
            }
            if (req.getLieuAdresse() == null || req.getLieuAdresse().trim().isBlank()) {
                throw new IllegalArgumentException("L'adresse est obligatoire pour une réunion en présentiel.");
            }
            if (req.getLieuVille() == null || req.getLieuVille().trim().isBlank()) {
                throw new IllegalArgumentException("La ville est obligatoire pour une réunion en présentiel.");
            }
            lieuNom = req.getLieuNom().trim();
            lieuAdresse = req.getLieuAdresse().trim();
            lieuVille = req.getLieuVille().trim();
            lieuComplement = req.getLieuComplement() != null ? req.getLieuComplement().trim() : null;
            validateCoordinates(req.getLieuLatitude(), req.getLieuLongitude());
            lieuLatitude = req.getLieuLatitude();
            lieuLongitude = req.getLieuLongitude();
        }

        int rappelMinutes = (req.getRappelMinutes() != null && req.getRappelMinutes() > 0) ? req.getRappelMinutes() : 60;

        Reunion reunion = Reunion.builder()
                .projet(projet)
                .entreprise(projet.getEntreprise())
                .volet(volet)
                .titre(req.getTitre() != null ? req.getTitre().trim() : "Réunion de coordination")
                .description(req.getDescription() != null ? req.getDescription().trim() : null)
                .dateDebut(req.getDateDebut())
                .dateFin(dateFin)
                // Keep the device's actual offset as the meeting wall-clock zone.
                // Server tzdb rules can disagree with a recently changed local offset.
                .timeZone(meetingZone.getId())
                .type(type)
                .lienVisio(lienVisio)
                .lieuNom(lieuNom)
                .lieuAdresse(lieuAdresse)
                .lieuVille(lieuVille)
                .lieuComplement(lieuComplement)
                .lieuLatitude(lieuLatitude)
                .lieuLongitude(lieuLongitude)
                .statut("PLANIFIEE")
                .rappelMinutes(rappelMinutes)
                .rappelEnvoye(false)
                .auteur(currentUser)
                .participants(new ArrayList<>())
                .build();

        Reunion savedReunion = reunionRepository.save(reunion);

        // Règle 1 : Tous les participants appartiennent au même volet (soit client, soit partenaire). Impossible de mélanger.
        Set<Long> inviteIds = resolveAllowedParticipants(projet, volet, currentUser, req.getParticipantIds());

        for (Long userId : inviteIds) {
            utilisateurRepository.findById(userId).ifPresent(user -> {
                ReunionParticipant participant = ReunionParticipant.builder()
                        .id(new ReunionParticipantId(savedReunion.getId(), user.getId()))
                        .reunion(savedReunion)
                        .utilisateur(user)
                        .reponse("EN_ATTENTE")
                        .build();
                reunionParticipantRepository.save(participant);
            });
        }

        for (Long userId : inviteIds) {
            utilisateurRepository.findById(userId).filter(user -> !user.getId().equals(currentUser.getId()))
                    .ifPresent(user -> sendMeetingInvitationEmail(savedReunion, user));
        }

        journalAuditService.logUserAction(currentUser, projet.getId(), volet.getId(),
                "REUNION_CREEE", "REUNION", savedReunion.getId(),
                "Création de la réunion « " + savedReunion.getTitre() + " » (" + type + ")");

        return toResponse(savedReunion);
    }

    // ──────────────────────────────────────────────────────────────────────────
    // MODIFICATION D'UNE RÉUNION
    // ──────────────────────────────────────────────────────────────────────────
    @Transactional
    public ReunionResponse updateReunion(Utilisateur currentUser, Long reunionId, UpdateReunionRequest req) {
        Reunion reunion = reunionRepository.findById(reunionId)
                .orElseThrow(() -> new IllegalArgumentException("Réunion introuvable."));

        verifyEnterpriseCompanyAccess(currentUser, reunion);

        // When editing, use the offset sent by the device before refreshing status.
        // This also repairs meetings closed early under an outdated zone rule.
        if (req.getTimeZone() != null || req.getTimeZoneOffsetMinutes() != null) {
            reunion.setTimeZone(resolveTimeZone(
                    req.getTimeZone() != null ? req.getTimeZone() : reunion.getTimeZone(),
                    req.getTimeZoneOffsetMinutes()).getId());
        }

        refreshMeetingStatus(reunion);

        Projet projet = reunion.getProjet();
        if (isProjetCloture(projet)) {
            throw new IllegalStateException("Ce projet est clôturé ou archivé. Les réunions sont en lecture seule.");
        }
        if (isVoletFerme(reunion.getVolet())) {
            throw new IllegalStateException("Le volet rattaché à cette réunion est fermé. La réunion est en lecture seule.");
        }

        // Cas : Ajout / Mise à jour uniquement du compte-rendu
        boolean isOnlyCompteRendu = isOnlyUpdatingCompteRendu(req);
        if (isOnlyCompteRendu) {
            // Règle 3 & 7 : Seul le compte rendu peut encore être ajouté après clôture (sauf si projet clôturé)
            reunion.setCompteRendu(req.getCompteRendu());
            Reunion saved = reunionRepository.save(reunion);
            journalAuditService.logUserAction(currentUser, projet != null ? projet.getId() : null,
                    reunion.getVolet() != null ? reunion.getVolet().getId() : null,
                    "REUNION_MODIFIEE", "REUNION", saved.getId(), "Mise à jour du compte-rendu");
            return toResponse(saved);
        }

        // Règle 2 : Seul l'auteur de la réunion (ou un Admin de l'entreprise) peut la modifier
        verifyAuthorOrAdmin(currentUser, reunion, "Seul l'auteur, le manager assigné ou un administrateur peut modifier cette réunion.");

        // Règle 3 : Une réunion Clôturée ou Annulée n'est plus modifiable
        if (!"PLANIFIEE".equalsIgnoreCase(reunion.getStatut())) {
            throw new IllegalStateException("Cette réunion est " + reunion.getStatut().toLowerCase()
                    + " et ne peut plus être modifiée. Seul le compte-rendu peut être ajouté.");
        }

        String oldType = normalizeType(reunion.getType());
        String oldLieuNom = reunion.getLieuNom();
        String oldLieuAdresse = reunion.getLieuAdresse();
        String oldLieuVille = reunion.getLieuVille();
        String oldLieuComplement = reunion.getLieuComplement();
        Double oldLieuLatitude = reunion.getLieuLatitude();
        Double oldLieuLongitude = reunion.getLieuLongitude();
        List<ReunionParticipant> oldParticipants = reunionParticipantRepository.findByReunionId(reunionId);
        Set<Long> oldParticipantIds = oldParticipants.stream().map(p -> p.getUtilisateur().getId()).collect(Collectors.toSet());

        // Titre & Description
        if (req.getTitre() != null && !req.getTitre().trim().isBlank()) {
            reunion.setTitre(req.getTitre().trim());
        }
        if (req.getDescription() != null) {
            reunion.setDescription(req.getDescription().trim());
        }
        if (req.getCompteRendu() != null) {
            reunion.setCompteRendu(req.getCompteRendu());
        }

        // Dates
        LocalDateTime newDebut = req.getDateDebut() != null ? req.getDateDebut() : reunion.getDateDebut();
        LocalDateTime newFin = req.getDateFin() != null ? req.getDateFin() : reunion.getDateFin();

        ZoneId meetingZone = resolveTimeZone(
                req.getTimeZone() != null ? req.getTimeZone() : reunion.getTimeZone(),
                req.getTimeZoneOffsetMinutes());
        boolean isOngoing = reunion.getDateDebut().isBefore(nowInTimeZone(meetingZone));
        if (isOngoing) {
            // Si son début est déjà passé mais pas encore clôturée : on ne peut plus changer la date/heure de début
            if (req.getDateDebut() != null && !req.getDateDebut().isEqual(reunion.getDateDebut())) {
                throw new IllegalArgumentException("La date et l'heure de début d'une réunion en cours ne peuvent plus être modifiées.");
            }
            newDebut = reunion.getDateDebut();
        } else {
            if (req.getDateDebut() != null) {
                LocalDateTime nowInMeetingZone = nowInTimeZone(meetingZone);
                if (req.getDateDebut().isBefore(nowInMeetingZone)) {
                    log.warn("Modification du début refusée: réunionId={}, dateDebut={}, fuseau={}, décalage appareil={} min, heure de référence={}",
                            reunionId, req.getDateDebut(), meetingZone, req.getTimeZoneOffsetMinutes(), nowInMeetingZone);
                    throw new IllegalArgumentException("L'heure de début est déjà passée.");
                }
                newDebut = req.getDateDebut();
                if (req.getDateFin() == null) {
                    newFin = newDebut.plusHours(1);
                }
            }
        }
        if (newFin != null && !newFin.isAfter(newDebut)) {
            throw new IllegalArgumentException("L'heure de fin doit être postérieure à l'heure de début.");
        }
        reunion.setDateDebut(newDebut);
        reunion.setDateFin(newFin);

        // Type et bascule En ligne / Présentiel
        if (req.getType() != null) {
            String newType = normalizeType(req.getType());
            reunion.setType(newType);
            if ("EN_LIGNE".equals(newType)) {
                String lien = req.getLienVisio() != null ? req.getLienVisio().trim() : reunion.getLienVisio();
                if (lien == null || lien.isBlank()) {
                    throw new IllegalArgumentException("Le lien de réunion est obligatoire pour une réunion en ligne.");
                }
                reunion.setLienVisio(lien);
                // Vider les champs présentiels
                reunion.setLieuNom(null);
                reunion.setLieuAdresse(null);
                reunion.setLieuVille(null);
                reunion.setLieuComplement(null);
                reunion.setLieuLatitude(null);
                reunion.setLieuLongitude(null);
            } else {
                // PRESENTIEL
                String nom = req.getLieuNom() != null ? req.getLieuNom().trim() : reunion.getLieuNom();
                String adresse = req.getLieuAdresse() != null ? req.getLieuAdresse().trim() : reunion.getLieuAdresse();
                String ville = req.getLieuVille() != null ? req.getLieuVille().trim() : reunion.getLieuVille();
                if (nom == null || nom.isBlank() || adresse == null || adresse.isBlank() || ville == null || ville.isBlank()) {
                    throw new IllegalArgumentException("Le nom du lieu, l'adresse et la ville sont obligatoires pour une réunion en présentiel.");
                }
                reunion.setLieuNom(nom);
                reunion.setLieuAdresse(adresse);
                reunion.setLieuVille(ville);
                reunion.setLieuComplement(req.getLieuComplement() != null ? req.getLieuComplement().trim() : reunion.getLieuComplement());
                if (req.getLieuLatitude() != null || req.getLieuLongitude() != null) {
                    validateCoordinates(req.getLieuLatitude(), req.getLieuLongitude());
                    reunion.setLieuLatitude(req.getLieuLatitude());
                    reunion.setLieuLongitude(req.getLieuLongitude());
                } else if (req.getLieuAdresse() != null && !req.getLieuAdresse().trim().equals(oldLieuAdresse)) {
                    // Une adresse retapée manuellement ne doit pas conserver l'ancien point GPS.
                    reunion.setLieuLatitude(null);
                    reunion.setLieuLongitude(null);
                }
                // Vider le lien visio
                reunion.setLienVisio(null);
            }
        } else {
            // Mise à jour partielle des champs selon le type actuel
            if ("EN_LIGNE".equalsIgnoreCase(reunion.getType())) {
                if (req.getLienVisio() != null) {
                    if (req.getLienVisio().trim().isBlank()) {
                        throw new IllegalArgumentException("Le lien de réunion ne peut pas être vide.");
                    }
                    reunion.setLienVisio(req.getLienVisio().trim());
                }
            } else {
                if (req.getLieuNom() != null) reunion.setLieuNom(req.getLieuNom().trim());
                if (req.getLieuAdresse() != null) reunion.setLieuAdresse(req.getLieuAdresse().trim());
                if (req.getLieuVille() != null) reunion.setLieuVille(req.getLieuVille().trim());
                if (req.getLieuComplement() != null) reunion.setLieuComplement(req.getLieuComplement().trim());
                if (req.getLieuLatitude() != null || req.getLieuLongitude() != null) {
                    validateCoordinates(req.getLieuLatitude(), req.getLieuLongitude());
                    reunion.setLieuLatitude(req.getLieuLatitude());
                    reunion.setLieuLongitude(req.getLieuLongitude());
                } else if ((req.getLieuAdresse() != null && !req.getLieuAdresse().trim().equals(oldLieuAdresse))
                        || (req.getLieuVille() != null && !req.getLieuVille().trim().equals(oldLieuVille))) {
                    reunion.setLieuLatitude(null);
                    reunion.setLieuLongitude(null);
                }
            }
        }

        if (req.getRappelMinutes() != null && req.getRappelMinutes() > 0) {
            reunion.setRappelMinutes(req.getRappelMinutes());
        }

        boolean locationChanged = "PRESENTIEL".equalsIgnoreCase(reunion.getType())
                && (!"PRESENTIEL".equalsIgnoreCase(oldType)
                    || !java.util.Objects.equals(oldLieuNom, reunion.getLieuNom())
                    || !java.util.Objects.equals(oldLieuAdresse, reunion.getLieuAdresse())
                    || !java.util.Objects.equals(oldLieuVille, reunion.getLieuVille())
                    || !java.util.Objects.equals(oldLieuComplement, reunion.getLieuComplement())
                    || !java.util.Objects.equals(oldLieuLatitude, reunion.getLieuLatitude())
                    || !java.util.Objects.equals(oldLieuLongitude, reunion.getLieuLongitude()));
        if (locationChanged) reunion.setLieuModifieAt(LocalDateTime.now(ZoneOffset.UTC));

        // Participants : les réponses existantes sont conservées pour les participants inchangés.
        if (req.getParticipantIds() != null) {
            Set<Long> allowedIds = resolveAllowedParticipants(projet, reunion.getVolet(), currentUser, req.getParticipantIds());
            List<ReunionParticipant> toRemove = oldParticipants.stream()
                    .filter(p -> !allowedIds.contains(p.getUtilisateur().getId())).toList();
            reunionParticipantRepository.deleteAll(toRemove);
            for (Long userId : allowedIds) {
                if (!oldParticipantIds.contains(userId)) utilisateurRepository.findById(userId).ifPresent(user -> {
                    ReunionParticipant participant = ReunionParticipant.builder()
                            .id(new ReunionParticipantId(reunion.getId(), user.getId()))
                            .reunion(reunion)
                            .utilisateur(user)
                            .reponse("EN_ATTENTE")
                            .build();
                    reunionParticipantRepository.save(participant);
                });
            }
        }

        Reunion saved = reunionRepository.save(reunion);

        journalAuditService.logUserAction(currentUser, projet != null ? projet.getId() : null,
                reunion.getVolet() != null ? reunion.getVolet().getId() : null,
                "REUNION_MODIFIEE", "REUNION", saved.getId(),
                "Modification de la réunion « " + saved.getTitre() + " »");

        List<ReunionParticipant> currentParticipants = reunionParticipantRepository.findByReunionId(reunionId);
        for (ReunionParticipant participant : currentParticipants) {
            Utilisateur user = participant.getUtilisateur();
            if (user == null || "REFUSE".equalsIgnoreCase(participant.getReponse())) continue;
            if (!oldParticipantIds.contains(user.getId())) sendMeetingInvitationEmail(saved, user);
            else if (locationChanged) sendMeetingLocationUpdateEmail(saved, user);
        }

        return toResponse(saved);
    }

    private void validateCoordinates(Double latitude, Double longitude) {
        if ((latitude == null) != (longitude == null)) {
            throw new IllegalArgumentException("La latitude et la longitude doivent être renseignées ensemble.");
        }
        if (latitude != null && (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180)) {
            throw new IllegalArgumentException("Les coordonnées du lieu ne sont pas valides.");
        }
    }

    private String meetingPageUrl(Reunion reunion, Utilisateur user) {
        String route = user != null && "CLIENT".equalsIgnoreCase(user.getRole()) ? "/client"
                : user != null && "PARTENAIRE".equalsIgnoreCase(user.getRole()) ? "/partenaire"
                : user != null && "MANAGER".equalsIgnoreCase(user.getProfil()) ? "/manager" : "/admin";
        return frontendUrl.replaceAll("/$", "") + route
                + "?projectId=" + (reunion.getProjet() != null ? reunion.getProjet().getId() : "")
                + "&meetingId=" + reunion.getId();
    }

    private String meetingMapUrl(Reunion reunion) {
        if (reunion.getLieuLatitude() != null && reunion.getLieuLongitude() != null) {
            return "https://www.openstreetmap.org/directions?to=" + reunion.getLieuLatitude() + "%2C" + reunion.getLieuLongitude();
        }
        String address = List.of(reunion.getLieuNom(), reunion.getLieuAdresse(), reunion.getLieuVille(), reunion.getLieuComplement())
                .stream().filter(value -> value != null && !value.isBlank()).collect(Collectors.joining(", "));
        return address.isBlank() ? null : "https://www.openstreetmap.org/search?query="
                + java.net.URLEncoder.encode(address, java.nio.charset.StandardCharsets.UTF_8);
    }

    private String meetingVenue(Reunion reunion) {
        return List.of(reunion.getLieuNom(), reunion.getLieuAdresse(), reunion.getLieuVille(), reunion.getLieuComplement())
                .stream().filter(value -> value != null && !value.isBlank()).collect(Collectors.joining(", "));
    }

    private void sendMeetingInvitationEmail(Reunion reunion, Utilisateur user) {
        try {
            ZoneId zone = resolveTimeZone(reunion.getTimeZone(), null);
            emailService.sendMeetingInvitation(user.getEmail(), user.getPrenom(), reunion.getTitre(),
                    reunion.getProjet() != null ? reunion.getProjet().getNom() : "votre projet",
                    reunion.getDateDebut(), reunion.getType(), reunion.getLienVisio(), meetingVenue(reunion),
                    zone.getId(), meetingPageUrl(reunion, user), meetingMapUrl(reunion));
        } catch (RuntimeException exception) {
            log.warn("Invitation email non envoyée pour la réunion {} au participant {} ({}).",
                    reunion.getId(), user.getId(), exception.getClass().getSimpleName());
        }
    }

    private void sendMeetingLocationUpdateEmail(Reunion reunion, Utilisateur user) {
        try {
            ZoneId zone = resolveTimeZone(reunion.getTimeZone(), null);
            emailService.sendMeetingLocationUpdate(user.getEmail(), user.getPrenom(), reunion.getTitre(),
                    reunion.getProjet() != null ? reunion.getProjet().getNom() : "votre projet",
                    reunion.getDateDebut(), meetingVenue(reunion), zone.getId(),
                    meetingPageUrl(reunion, user), meetingMapUrl(reunion));
        } catch (RuntimeException exception) {
            log.warn("Notification email de changement de lieu non envoyée pour la réunion {} au participant {} ({}).",
                    reunion.getId(), user.getId(), exception.getClass().getSimpleName());
        }
    }

    // ──────────────────────────────────────────────────────────────────────────
    // ANNULATION D'UNE RÉUNION
    // ──────────────────────────────────────────────────────────────────────────
    @Transactional
    public void deleteReunion(Utilisateur currentUser, Long reunionId, String motif) {
        Reunion reunion = reunionRepository.findById(reunionId)
                .orElseThrow(() -> new IllegalArgumentException("Réunion introuvable."));

        verifyEnterpriseCompanyAccess(currentUser, reunion);

        refreshMeetingStatus(reunion);

        if (motif == null || motif.trim().isEmpty()) {
            throw new IllegalArgumentException("Le motif d'annulation est obligatoire.");
        }

        if (isProjetCloture(reunion.getProjet())) {
            throw new IllegalStateException("Ce projet est clôturé ou archivé. Impossible d'annuler une réunion.");
        }
        if (isVoletFerme(reunion.getVolet())) {
            throw new IllegalStateException("Le volet rattaché est fermé. La réunion est en lecture seule.");
        }

        // Règle 2 : Seul l'auteur de la réunion (ou un Admin de l'entreprise) peut l'annuler
        verifyAuthorOrAdmin(currentUser, reunion, "Seul l'auteur, le manager assigné ou un administrateur peut annuler cette réunion.");

        // Règle 3 : Une réunion Clôturée ou déjà Annulée n'est plus annulable
        if (!"PLANIFIEE".equalsIgnoreCase(reunion.getStatut())) {
            throw new IllegalStateException("Impossible d'annuler une réunion déjà " + reunion.getStatut().toLowerCase() + ".");
        }

        reunion.setStatut("ANNULEE");
        reunion.setMotifAnnulation(motif.trim());
        reunionRepository.save(reunion);

        journalAuditService.logUserAction(currentUser, reunion.getProjet() != null ? reunion.getProjet().getId() : null,
                reunion.getVolet() != null ? reunion.getVolet().getId() : null,
                "REUNION_MODIFIEE", "REUNION", reunion.getId(),
                "Annulation de la réunion « " + reunion.getTitre() + " ». Motif : " + motif.trim());
    }

    /** Legacy entry point kept for existing callers; an omitted reason is rejected by the main method. */
    @Transactional
    public void deleteReunion(Utilisateur currentUser, Long reunionId) {
        deleteReunion(currentUser, reunionId, null);
    }

    // ──────────────────────────────────────────────────────────────────────────
    // RÉPONSE À L'INVITATION (CLIENT OU PARTENAIRE)
    // ──────────────────────────────────────────────────────────────────────────
    @Transactional
    public ReunionResponse repondreInvitation(Utilisateur currentUser, Long reunionId, String rawReponse, String motif) {
        Reunion reunion = reunionRepository.findById(reunionId)
                .orElseThrow(() -> new IllegalArgumentException("Réunion introuvable."));

        // Règle 7 : Si le projet est Clôturé, toutes ses réunions passent en lecture seule
        if (isProjetCloture(reunion.getProjet())) {
            throw new SecurityException("Le projet est clôturé ou archivé, aucune réponse possible.");
        }
        // Règle 8 : Si le volet d'un partenaire est fermé, ses réunions passent en lecture seule
        if (isVoletFerme(reunion.getVolet())) {
            throw new SecurityException("Le volet est fermé, aucune réponse possible.");
        }
        String currentRole = currentUser.getRole() == null ? "" : currentUser.getRole().toUpperCase();
        String meetingVolet = reunion.getVolet() == null || reunion.getVolet().getType() == null
                ? "CLIENT" : reunion.getVolet().getType().toUpperCase();
        if (("CLIENT".equals(currentRole) && !"CLIENT".equals(meetingVolet))
                || ("PARTENAIRE".equals(currentRole) && !"PARTENAIRE".equals(meetingVolet))) {
            throw new SecurityException("Accès refusé à cette réunion.");
        }

        // Règle 6 : Un participant peut accepter ou refuser tant que la réunion est planifiée
        if (!"PLANIFIEE".equalsIgnoreCase(reunion.getStatut())) {
            throw new IllegalStateException("La réunion est " + reunion.getStatut().toLowerCase() + " (plus de réponse possible).");
        }

        String reponse = "REFUSE".equalsIgnoreCase(rawReponse) ? "REFUSE" : "ACCEPTE";
        if ("REFUSE".equals(reponse) && (motif == null || motif.trim().isBlank())) {
            throw new IllegalArgumentException("Le motif du refus est obligatoire.");
        }
        if ("REFUSE".equals(reponse) && motif.trim().length() > 500) {
            throw new IllegalArgumentException("Le motif du refus ne peut pas dépasser 500 caractères.");
        }

        // Vérification de légitimité de l'invité
        ReunionParticipant participant = reunionParticipantRepository
                .findByReunionIdAndUtilisateurId(reunionId, currentUser.getId())
                .orElseThrow(() -> new SecurityException("Vous n'êtes pas invité à cette réunion."));

        participant.setReponse(reponse);
        participant.setMotifRefus("REFUSE".equals(reponse) ? motif.trim() : null);
        reunionParticipantRepository.save(participant);

        journalAuditService.logUserAction(currentUser,
                reunion.getProjet() != null ? reunion.getProjet().getId() : null,
                reunion.getVolet() != null ? reunion.getVolet().getId() : null,
                "REUNION_REPONSE", "REUNION", reunion.getId(),
                "Réponse à l'invitation « " + reunion.getTitre() + " » : " + reponse
                        + ("REFUSE".equals(reponse) ? " — Motif : " + motif.trim() : ""));

        return toResponse(reunion);
    }

    // ──────────────────────────────────────────────────────────────────────────
    // CONSULTATION D'UNE RÉUNION PAR ID
    // ──────────────────────────────────────────────────────────────────────────
    @Transactional(readOnly = true)
    public ReunionResponse getReunionById(Utilisateur currentUser, Long reunionId) {
        Reunion reunion = reunionRepository.findById(reunionId)
                .orElseThrow(() -> new IllegalArgumentException("Réunion introuvable."));

        verifyViewAccess(currentUser, reunion);
        return toResponse(reunion);
    }

    // ──────────────────────────────────────────────────────────────────────────
    // CONSULTATION PAR PROJET
    // ──────────────────────────────────────────────────────────────────────────
    @Transactional(readOnly = true)
    public List<ReunionResponse> getReunionsByProject(Utilisateur currentUser, Long projetId) {
        String role = currentUser.getRole() != null ? currentUser.getRole().toUpperCase() : "ENTREPRISE";
        Projet project = projetRepository.findById(projetId)
                .orElseThrow(() -> new IllegalArgumentException("Projet introuvable."));
        verifyProjectMeetingAccess(currentUser, project);

        if ("CLIENT".equals(role)) {
            // Client ne voit que son projet et strictement le volet CLIENT
            projetRepository.findById(projetId)
                    .filter(p -> p.getEntreprise() != null && currentUser.getEntreprise() != null
                            && p.getEntreprise().getId().equals(currentUser.getEntreprise().getId())
                            && p.getClient() != null && p.getClient().getId().equals(currentUser.getId())
                            && p.getVolets().stream().anyMatch(v -> "CLIENT".equalsIgnoreCase(v.getType()) && "ACTIF".equalsIgnoreCase(v.getStatut())))
                    .orElseThrow(() -> new SecurityException("Accès non autorisé à ce projet."));

            return reunionRepository.findByProjetIdOrderByDateDebutAsc(projetId).stream()
                    .filter(r -> r.getVolet() != null && "ACTIF".equalsIgnoreCase(r.getVolet().getStatut())
                            && "CLIENT".equalsIgnoreCase(r.getVolet().getType()) && isInvited(r, currentUser))
                    .map(this::toResponse)
                    .collect(Collectors.toList());
        }

        if ("PARTENAIRE".equals(role)) {
            // Partenaire ne voit que son propre volet partenaire
            boolean hasActiveVolet = voletRepository.findAllByProjetIdAndType(projetId, "PARTENAIRE").stream()
                    .anyMatch(v -> "ACTIF".equalsIgnoreCase(v.getStatut()) && v.getPartenaire() != null
                            && v.getPartenaire().getId().equals(currentUser.getId()) && v.getProjet().getEntreprise().getId().equals(currentUser.getEntreprise().getId()));
            if (!hasActiveVolet) throw new SecurityException("Accès non autorisé à ce projet.");
            return reunionRepository.findByProjetIdOrderByDateDebutAsc(projetId).stream()
                    .filter(r -> r.getVolet() != null && "PARTENAIRE".equalsIgnoreCase(r.getVolet().getType())
                            && "ACTIF".equalsIgnoreCase(r.getVolet().getStatut())
                            && r.getVolet().getPartenaire() != null
                            && r.getVolet().getPartenaire().getId().equals(currentUser.getId())
                            && isInvited(r, currentUser))
                    .map(this::toResponse)
                    .collect(Collectors.toList());
        }

        // Entreprise (Admin / Manager)
        Projet projet = projetRepository.findByIdAndEntrepriseId(projetId, currentUser.getEntreprise().getId())
                .orElseThrow(() -> new IllegalArgumentException("Projet introuvable ou accès non autorisé."));
        if ("MANAGER".equalsIgnoreCase(currentUser.getProfil())
                && !projet.hasManager(currentUser.getId())) {
            throw new SecurityException("Accès non autorisé : vous n'êtes pas assigné à ce projet.");
        }

        return reunionRepository.findByProjetIdOrderByDateDebutAsc(projetId).stream()
                .map(this::toResponse)
                .collect(Collectors.toList());
    }

    // ──────────────────────────────────────────────────────────────────────────
    // LISTE GÉNÉRALE DES RÉUNIONS (POUR L'ESPACE CONNECTÉ)
    // ──────────────────────────────────────────────────────────────────────────
    @Transactional(readOnly = true)
    public List<ReunionResponse> getReunionsEntreprise(Utilisateur currentUser) {
        String role = currentUser.getRole() != null ? currentUser.getRole().toUpperCase() : "ENTREPRISE";

        if ("CLIENT".equals(role)) {
            return reunionRepository.findByClientIdOrParticipant(currentUser.getId()).stream()
                    .filter(r -> r.getVolet() != null && "ACTIF".equalsIgnoreCase(r.getVolet().getStatut())
                            && "CLIENT".equalsIgnoreCase(r.getVolet().getType()) && isInvited(r, currentUser))
                    .map(this::toResponse)
                    .collect(Collectors.toList());
        }

        if ("PARTENAIRE".equals(role)) {
            return reunionRepository.findByPartenaireIdOrParticipant(currentUser.getId()).stream()
                    .filter(r -> r.getVolet() != null && "PARTENAIRE".equalsIgnoreCase(r.getVolet().getType())
                            && "ACTIF".equalsIgnoreCase(r.getVolet().getStatut())
                            && r.getVolet().getPartenaire() != null
                            && r.getVolet().getPartenaire().getId().equals(currentUser.getId())
                            && isInvited(r, currentUser))
                    .map(this::toResponse)
                    .collect(Collectors.toList());
        }

        if ("MANAGER".equalsIgnoreCase(currentUser.getProfil()) || "MANAGER".equalsIgnoreCase(role)) {
            return reunionRepository.findByEntrepriseId(currentUser.getEntreprise().getId()).stream()
                    .filter(reunion -> reunion.getProjet() != null
                            ? reunion.getProjet().hasManager(currentUser.getId())
                            : (reunion.getAuteur() != null && reunion.getAuteur().getId().equals(currentUser.getId()))
                                || (reunion.getParticipants() != null && reunion.getParticipants().stream()
                                    .anyMatch(p -> p.getUtilisateur().getId().equals(currentUser.getId()))))
                    .map(this::toResponse)
                    .collect(Collectors.toList());
        }

        // Admin Entreprise : voit toutes les réunions de son entreprise
        return reunionRepository.findByEntrepriseId(currentUser.getEntreprise().getId()).stream()
                .map(this::toResponse)
                .collect(Collectors.toList());
    }

    // ──────────────────────────────────────────────────────────────────────────
    // RÈGLE 4 : CLÔTURE AUTOMATIQUE RÉCURRENTE (TOUTES LES 60 SECONDES)
    // ──────────────────────────────────────────────────────────────────────────
    @Scheduled(fixedDelay = 60000)
    @Transactional
    public void autoCloturerReunionsDepassees() {
        // Répare les clôtures prématurées enregistrées par l'ancienne comparaison
        // de fuseau : dans l'application, CLOTUREE est uniquement posé par ce job.
        for (Reunion r : reunionRepository.findByStatut("CLOTUREE")) {
            LocalDateTime echeanceFin = getEcheanceFin(r);
            if (echeanceFin == null) continue;

            ZoneId meetingZone = getMeetingZone(r);
            if (!isEndReached(r, Instant.now())) {
                r.setStatut("PLANIFIEE");
                reunionRepository.save(r);
                log.warn("Réouverture de la réunion ID {} « {} » : clôture prématurée, fin prévue {} ({})",
                        r.getId(), r.getTitre(), echeanceFin, meetingZone);
            }
        }

        List<Reunion> planifiees = reunionRepository.findByStatut("PLANIFIEE");

        for (Reunion r : planifiees) {
            LocalDateTime echeanceFin = getEcheanceFin(r);
            if (echeanceFin == null) continue;

            // date_debut/date_fin sont des heures locales du fuseau de la réunion.
            // Convertir la fin en instant évite toute dépendance au fuseau du serveur.
            ZoneId meetingZone = getMeetingZone(r);
            if (isEndReached(r, Instant.now())) {
                r.setStatut("CLOTUREE");
                reunionRepository.save(r);
                log.info("Clôture automatique de la réunion ID {} « {} » (échéance fin {})",
                        r.getId(), r.getTitre(), echeanceFin);

                // Règle 10 : Tracé comme action du système (userId = null)
                Long entrepriseId = r.getEntreprise() != null ? r.getEntreprise().getId()
                        : (r.getProjet() != null && r.getProjet().getEntreprise() != null ? r.getProjet().getEntreprise().getId() : 1L);

                journalAuditService.logAction(entrepriseId, null,
                        r.getProjet() != null ? r.getProjet().getId() : null,
                        r.getVolet() != null ? r.getVolet().getId() : null,
                        "REUNION_CLOTUREE_AUTO", "REUNION", r.getId(),
                        "Clôture automatique du système : échéance dépassée", "SYSTEM");
            }
        }
    }

    private LocalDateTime getEcheanceFin(Reunion reunion) {
        if (reunion.getDateFin() != null) return reunion.getDateFin();
        return reunion.getDateDebut() != null ? reunion.getDateDebut().plusHours(1) : null;
    }

    private boolean isEndReached(Reunion reunion, Instant now) {
        LocalDateTime end = getEcheanceFin(reunion);
        if (end == null) return false;
        return !end.atZone(getMeetingZone(reunion)).toInstant().isAfter(now);
    }

    private String getEffectiveMeetingStatus(Reunion reunion) {
        String status = reunion.getStatut() == null ? "PLANIFIEE" : reunion.getStatut().toUpperCase();
        if ("ANNULEE".equals(status)) return status;
        LocalDateTime end = getEcheanceFin(reunion);
        if (end == null) return status;
        return isEndReached(reunion, Instant.now()) ? "CLOTUREE" : "PLANIFIEE";
    }

    /** Keep the persisted state aligned with the scheduled end, never the start. */
    private void refreshMeetingStatus(Reunion reunion) {
        String effectiveStatus = getEffectiveMeetingStatus(reunion);
        if (!effectiveStatus.equalsIgnoreCase(reunion.getStatut())) {
            reunion.setStatut(effectiveStatus);
            reunionRepository.save(reunion);
        }
    }

    private ZoneId getMeetingZone(Reunion reunion) {
        try {
            return ZoneId.of(normalizeTimeZone(reunion.getTimeZone()));
        } catch (RuntimeException ex) {
            String fallback = appTimeZone == null || appTimeZone.isBlank()
                    ? "Africa/Casablanca" : appTimeZone;
            return ZoneId.of(fallback);
        }
    }

    // ──────────────────────────────────────────────────────────────────────────
    // RÈGLE 5 : RAPPEL AUTOMATIQUE DES RÉUNIONS (TOUTES LES 60 SECONDES)
    // ──────────────────────────────────────────────────────────────────────────
    @Scheduled(fixedDelay = 60000)
    @Transactional
    public void envoyerRappelsAutomatiques() {
        List<Reunion> planifiees = reunionRepository.findByStatut("PLANIFIEE");

        for (Reunion r : planifiees) {
            int minutesAvant = r.getRappelMinutes() != null && r.getRappelMinutes() > 0 ? r.getRappelMinutes() : 60;
            LocalDateTime momentRappel = r.getDateDebut().minusMinutes(minutesAvant);
            ZoneId meetingZone = getMeetingZone(r);
            LocalDateTime now = nowInTimeZone(meetingZone);

            if (!now.isBefore(momentRappel) && now.isBefore(r.getDateDebut())) {
                log.info("Rappel déclenché pour la réunion {} ({} minutes avant, fuseau {})",
                        r.getId(), minutesAvant, meetingZone);
                for (ReunionParticipant participant : reunionParticipantRepository.findByReunionId(r.getId())) {
                    Utilisateur user = participant.getUtilisateur();
                    if (!isEligibleForMeetingReminder(user)
                            || "REFUSE".equalsIgnoreCase(participant.getReponse())) continue;

                    if (!Boolean.TRUE.equals(participant.getRappelNotificationEnvoye())) {
                        try {
                            participant.setRappelNotificationEnvoye(true);
                            reunionParticipantRepository.save(participant);
                        } catch (Exception ex) {
                            log.error("Échec de création du rappel notification réunion {} pour participant {}: {}",
                                    r.getId(), user.getId(), ex.getMessage());
                        }
                    }

                    if (!Boolean.TRUE.equals(participant.getRappelEmailEnvoye())) {
                        try {
                            String venue = String.join(", ", List.of(
                                    r.getLieuNom() == null ? "" : r.getLieuNom(),
                                    r.getLieuAdresse() == null ? "" : r.getLieuAdresse(),
                                    r.getLieuVille() == null ? "" : r.getLieuVille(),
                                    r.getLieuComplement() == null ? "" : r.getLieuComplement()
                            ).stream().filter(s -> !s.isBlank()).toList());
                            String route = "CLIENT".equalsIgnoreCase(user.getRole()) ? "/client"
                                    : "PARTENAIRE".equalsIgnoreCase(user.getRole()) ? "/partenaire"
                                    : "MANAGER".equalsIgnoreCase(user.getProfil()) ? "/manager" : "/admin";
                            String meetingUrl = frontendUrl.replaceAll("/$", "") + route
                                    + "?projectId=" + (r.getProjet() != null ? r.getProjet().getId() : "")
                                    + "&meetingId=" + r.getId();
                            emailService.sendMeetingReminder(user.getEmail(), user.getPrenom(), r.getTitre(),
                                    r.getProjet() != null ? r.getProjet().getNom() : "votre projet",
                                    r.getDateDebut(), r.getType(), r.getLienVisio(), venue,
                                    meetingZone.getId(), meetingUrl, meetingMapUrl(r));
                            participant.setRappelEmailEnvoye(true);
                            reunionParticipantRepository.save(participant);
                        } catch (Exception ex) {
                            log.error("Échec du rappel email réunion {} pour participant {}: {}",
                                    r.getId(), user.getId(), ex.getMessage());
                        }
                    }
                }

                boolean allSent = reunionParticipantRepository.findByReunionId(r.getId()).stream()
                        .filter(p -> isEligibleForMeetingReminder(p.getUtilisateur())
                                && !"REFUSE".equalsIgnoreCase(p.getReponse()))
                        .allMatch(p -> Boolean.TRUE.equals(p.getRappelNotificationEnvoye())
                                && Boolean.TRUE.equals(p.getRappelEmailEnvoye()));
                if (allSent && !Boolean.TRUE.equals(r.getRappelEnvoye())) {
                    r.setRappelEnvoye(true);
                    reunionRepository.save(r);
                    Long entrepriseId = r.getEntreprise() != null ? r.getEntreprise().getId()
                            : (r.getProjet() != null && r.getProjet().getEntreprise() != null ? r.getProjet().getEntreprise().getId() : 1L);
                    journalAuditService.logAction(entrepriseId, null,
                            r.getProjet() != null ? r.getProjet().getId() : null,
                            r.getVolet() != null ? r.getVolet().getId() : null,
                            "REUNION_RAPPEL", "REUNION", r.getId(),
                            "Rappels email et notification envoyés aux participants (" + minutesAvant + " min avant)", "SYSTEM");
                }
            }
        }
    }

    private boolean isEligibleForMeetingReminder(Utilisateur user) {
        if (user == null) return false;
        // Un compte en attente d'acceptation reste joignable par email. Un compte
        // désactivé après activation (sans changement de mot de passe requis) ne l'est pas.
        return Boolean.TRUE.equals(user.getActif()) || Boolean.TRUE.equals(user.getMustChangePassword());
    }

    // ──────────────────────────────────────────────────────────────────────────
    // HELPERS & VALIDATIONS
    // ──────────────────────────────────────────────────────────────────────────
    private Set<Long> resolveAllowedParticipants(Projet projet, Volet volet, Utilisateur currentUser, List<Long> requestedIds) {
        Set<Long> allowed = new LinkedHashSet<>();
        String voletType = volet != null ? volet.getType() : "CLIENT";

        // Règle 1 : Seuls les membres du volet concerné sont admis (pas de mélange)
        if ("CLIENT".equalsIgnoreCase(voletType)) {
            if (projet.getClient() != null) {
                allowed.add(projet.getClient().getId());
            }
        } else if ("PARTENAIRE".equalsIgnoreCase(voletType)) {
            if (volet.getPartenaire() != null && "ACTIF".equalsIgnoreCase(volet.getStatut())) {
                allowed.add(volet.getPartenaire().getId());
            }
        }

        // Chaque réunion inclut automatiquement le responsable affecté au projet.
        // Ainsi, une réunion créée par l'admin invite bien le manager du projet;
        // si ce manager crée lui-même la réunion, il reste l'organisateur et n'est
        // pas dupliqué comme participant.
        projet.getManagers().stream().map(Utilisateur::getId).forEach(allowed::add);

        // L'auteur ou le manager du projet de l'entreprise
        if (requestedIds != null) {
            for (Long uid : requestedIds) {
                utilisateurRepository.findById(uid).ifPresent(u -> {
                    String uRole = u.getRole() != null ? u.getRole().toUpperCase() : "ENTREPRISE";
                    if ("ENTREPRISE".equals(uRole)) {
                        // Membre de la même entreprise
                        if (u.getEntreprise() != null && currentUser.getEntreprise() != null
                                && u.getEntreprise().getId().equals(currentUser.getEntreprise().getId())) {
                            allowed.add(u.getId());
                        }
                    } else if ("CLIENT".equals(uRole) && "CLIENT".equalsIgnoreCase(voletType)) {
                        if (projet.getClient() != null && projet.getClient().getId().equals(u.getId())) {
                            allowed.add(u.getId());
                        }
                    } else if ("PARTENAIRE".equals(uRole) && "PARTENAIRE".equalsIgnoreCase(voletType)) {
                        if (volet.getPartenaire() != null && volet.getPartenaire().getId().equals(u.getId())) {
                            allowed.add(u.getId());
                        }
                    }
                });
            }
        }

        // Les organisateurs client et partenaire restent participants pour recevoir
        // les mises à jour et rappels. Les organisateurs entreprise restent exclus.
        if (!"CLIENT".equalsIgnoreCase(currentUser.getRole())
                && !"PARTENAIRE".equalsIgnoreCase(currentUser.getRole())) allowed.remove(currentUser.getId());
        return allowed;
    }

    private void verifyAuthorOrAdmin(Utilisateur currentUser, Reunion reunion, String message) {
        if ("ADMIN".equalsIgnoreCase(currentUser.getProfil())) {
            return; // Admin a tous les droits au sein de son entreprise
        }
        if (reunion.getAuteur() != null && reunion.getAuteur().getId().equals(currentUser.getId())) {
            return;
        }
        boolean isManager = "MANAGER".equalsIgnoreCase(currentUser.getProfil())
                || "MANAGER".equalsIgnoreCase(currentUser.getRole());
        if (isManager && reunion.getProjet() != null && reunion.getProjet().hasManager(currentUser.getId())) {
            return;
        }
        throw new SecurityException(message);
    }

    private void verifyEnterpriseCompanyAccess(Utilisateur currentUser, Reunion reunion) {
        requireEntrepriseTeam(currentUser, "Opération réservée à l'équipe entreprise.");
        Long entId = reunion.getEntreprise() != null ? reunion.getEntreprise().getId()
                : (reunion.getProjet() != null && reunion.getProjet().getEntreprise() != null ? reunion.getProjet().getEntreprise().getId() : null);

        if (entId != null && !entId.equals(currentUser.getEntreprise().getId())) {
            throw new SecurityException("Accès non autorisé : cette réunion appartient à une autre entreprise.");
        }
        if ("MANAGER".equalsIgnoreCase(currentUser.getProfil())
                && (reunion.getProjet() == null || !reunion.getProjet().hasManager(currentUser.getId()))) {
            throw new SecurityException("Accès non autorisé : vous n'êtes pas assigné au projet de cette réunion.");
        }
    }

    private void verifyViewAccess(Utilisateur currentUser, Reunion reunion) {
        String role = currentUser.getRole() != null ? currentUser.getRole().toUpperCase() : "ENTREPRISE";

        if ("CLIENT".equals(role)) {
            // Un client ne doit JAMAIS voir les volets partenaires
            if (reunion.getVolet() != null && "PARTENAIRE".equalsIgnoreCase(reunion.getVolet().getType())) {
                throw new SecurityException("Accès refusé.");
            }
            boolean isClientOfProject = reunion.getProjet() != null && reunion.getProjet().getClient() != null
                    && reunion.getProjet().getClient().getId().equals(currentUser.getId());
            boolean isParticipant = reunion.getParticipants() != null && reunion.getParticipants().stream()
                    .anyMatch(p -> p.getUtilisateur().getId().equals(currentUser.getId()));
            if (!isClientOfProject || reunion.getVolet() == null
                    || !"ACTIF".equalsIgnoreCase(reunion.getVolet().getStatut()) || !isParticipant) {
                throw new SecurityException("Accès non autorisé.");
            }
            return;
        }

        if ("PARTENAIRE".equals(role)) {
            // Un partenaire ne voit que son propre volet
            if (reunion.getVolet() == null || !"ACTIF".equalsIgnoreCase(reunion.getVolet().getStatut())
                    || !"PARTENAIRE".equalsIgnoreCase(reunion.getVolet().getType())) {
                throw new SecurityException("Accès refusé.");
            }
            boolean isPartnerOfVolet = reunion.getVolet().getPartenaire() != null
                    && reunion.getVolet().getPartenaire().getId().equals(currentUser.getId());
            boolean isParticipant = reunion.getParticipants() != null && reunion.getParticipants().stream()
                    .anyMatch(p -> p.getUtilisateur().getId().equals(currentUser.getId()));
            if (!isPartnerOfVolet || !isParticipant) {
                throw new SecurityException("Accès non autorisé.");
            }
            return;
        }

        // Entreprise
        verifyEnterpriseCompanyAccess(currentUser, reunion);
    }

    @Transactional(readOnly = true)
    public Reunion getAccessibleReunion(Utilisateur currentUser, Long reunionId) {
        Reunion reunion = reunionRepository.findById(reunionId)
                .orElseThrow(() -> new IllegalArgumentException("Réunion introuvable."));
        verifyViewAccess(currentUser, reunion);
        return reunion;
    }

    @Transactional(readOnly = true)
    public Reunion getReunionForMinutesUpload(Utilisateur currentUser, Long reunionId) {
        Reunion reunion = getAccessibleReunion(currentUser, reunionId);
        verifyAuthorOrAdmin(currentUser, reunion,
                "Seul l’organisateur, un manager assigné ou un administrateur peut ajouter le PV.");
        if (reunion.getStatut() != null && "ANNULEE".equalsIgnoreCase(reunion.getStatut())) {
            throw new IllegalStateException("Le PV ne peut pas être ajouté à une réunion annulée.");
        }
        if (reunion.getProjet() != null && isProjetCloture(reunion.getProjet())) {
            throw new IllegalStateException("Le projet est clôturé : l’ajout de documents est désactivé.");
        }
        if (reunion.getVolet() != null && !"ACTIF".equalsIgnoreCase(reunion.getVolet().getStatut())) {
            throw new IllegalStateException("Ce volet est fermé : l’ajout de documents est désactivé.");
        }
        return reunion;
    }

    private void verifyProjectMeetingAccess(Utilisateur user, Projet project) {
        if (user == null || project == null) throw new SecurityException("Accès non autorisé à ce projet.");
        String role = user.getRole() == null ? "" : user.getRole().toUpperCase();
        if ("CLIENT".equals(role)) {
            if (project.getClient() == null || !project.getClient().getId().equals(user.getId()))
                throw new SecurityException("Accès non autorisé à ce projet.");
        } else if ("PARTENAIRE".equals(role)) {
            boolean assigned = project.getVolets() != null && project.getVolets().stream().anyMatch(v ->
                    "PARTENAIRE".equalsIgnoreCase(v.getType()) && v.getPartenaire() != null
                            && v.getPartenaire().getId().equals(user.getId()));
            if (!assigned) throw new SecurityException("Aucun volet partenaire ne vous est assigné dans ce projet.");
        } else {
            if (user.getEntreprise() == null || project.getEntreprise() == null
                    || !user.getEntreprise().getId().equals(project.getEntreprise().getId()))
                throw new SecurityException("Accès non autorisé à ce projet.");
            if ("MANAGER".equalsIgnoreCase(user.getProfil()) && !project.hasManager(user.getId()))
                throw new SecurityException("Vous n'êtes pas assigné à ce projet.");
        }
    }

    private boolean isInvited(Reunion reunion, Utilisateur user) {
        return reunion.getParticipants() != null && reunion.getParticipants().stream()
                .anyMatch(participant -> participant.getUtilisateur() != null
                        && participant.getUtilisateur().getId().equals(user.getId()));
    }

    private boolean isOnlyUpdatingCompteRendu(UpdateReunionRequest req) {
        return req.getCompteRendu() != null
                && req.getTitre() == null
                && req.getDescription() == null
                && req.getDateDebut() == null
                && req.getDateFin() == null
                && req.getType() == null
                && req.getLienVisio() == null
                && req.getLieuNom() == null
                && req.getLieuAdresse() == null
                && req.getLieuVille() == null
                && req.getParticipantIds() == null;
    }

    private String normalizeType(String raw) {
        if (raw == null || raw.trim().isBlank()) return "EN_LIGNE";
        String s = raw.trim().toUpperCase();
        if (s.contains("PRESENTIEL")) return "PRESENTIEL";
        return "EN_LIGNE";
    }

    private boolean isProjetCloture(Projet projet) {
        if (projet == null || projet.getStatut() == null) return false;
        String s = projet.getStatut().toUpperCase();
        return "CLOTURE".equals(s) || "TERMINE".equals(s) || "ARCHIVE".equals(s);
    }

    private boolean isVoletFerme(Volet volet) {
        if (volet == null || volet.getStatut() == null) return false;
        return "FERME".equalsIgnoreCase(volet.getStatut());
    }

    private void requireEntrepriseTeam(Utilisateur currentUser, String message) {
        if (currentUser == null || currentUser.getEntreprise() == null
                || "CLIENT".equalsIgnoreCase(currentUser.getRole())
                || "PARTENAIRE".equalsIgnoreCase(currentUser.getRole())) {
            throw new SecurityException(message);
        }
    }

    private LocalDateTime nowInAppTimeZone() {
        String zone = appTimeZone == null || appTimeZone.isBlank() ? "Africa/Casablanca" : appTimeZone;
        return nowInTimeZone(ZoneId.of(zone));
    }

    private LocalDateTime nowInTimeZone(ZoneId zone) {
        return LocalDateTime.now(zone).withSecond(0).withNano(0);
    }

    private ZoneId resolveTimeZone(String requestedZone, Integer offsetMinutes) {
        if (offsetMinutes != null) {
            if (Math.abs(offsetMinutes) > 14 * 60) {
                throw new IllegalArgumentException("Le décalage horaire fourni est invalide.");
            }
            ZoneOffset deviceOffset = ZoneOffset.ofTotalSeconds(-offsetMinutes * 60);
            // A GMT fixed-offset ID is understood by both java.time and browser
            // Intl APIs, unlike a bare offset ID on some browser versions.
            return ZoneId.of(deviceOffset.equals(ZoneOffset.UTC) ? "GMT" : "GMT" + deviceOffset.getId());
        }
        return ZoneId.of(normalizeTimeZone(requestedZone));
    }

    private String normalizeTimeZone(String requestedZone) {
        String fallback = appTimeZone == null || appTimeZone.isBlank() ? "Africa/Casablanca" : appTimeZone;
        if (requestedZone == null || requestedZone.isBlank()) {
            requestedZone = fallback;
        }
        try {
            return ZoneId.of(requestedZone).getId();
        } catch (java.time.DateTimeException e) {
            throw new IllegalArgumentException("Le fuseau horaire fourni est invalide.");
        }
    }

    private ReunionResponse toResponse(Reunion reunion) {
        List<ParticipantDto> participantDtos = reunionParticipantRepository
                .findByReunionId(reunion.getId())
                .stream()
                .map(p -> ParticipantDto.builder()
                        .userId(p.getUtilisateur().getId())
                        .nom(p.getUtilisateur().getNom())
                        .prenom(p.getUtilisateur().getPrenom())
                        .reponse(p.getReponse())
                        .motifRefus(p.getMotifRefus())
                        .build())
                .collect(Collectors.toList());

        Long projetId = reunion.getProjet() != null ? reunion.getProjet().getId() : null;
        String projetNom = reunion.getProjet() != null
                ? reunion.getProjet().getNom()
                : (reunion.getDemande() != null ? ("Demande: " + reunion.getDemande().getTitre()) : "Général");

        Volet volet = reunion.getVolet();
        String voletType = volet != null && volet.getType() != null ? volet.getType() : "CLIENT";
        String voletNom = "PARTENAIRE".equalsIgnoreCase(voletType) ? "Volet partenaire" : "Volet client";

        String clientNom = (reunion.getProjet() != null && reunion.getProjet().getClient() != null)
                ? (reunion.getProjet().getClient().getRaisonSociale() != null
                ? reunion.getProjet().getClient().getRaisonSociale()
                : (reunion.getProjet().getClient().getPrenom() + " " + reunion.getProjet().getClient().getNom()).trim())
                : null;

        String partenaireNom = (volet != null && volet.getPartenaire() != null)
                ? (volet.getPartenaire().getRaisonSociale() != null
                ? volet.getPartenaire().getRaisonSociale()
                : (volet.getPartenaire().getPrenom() + " " + volet.getPartenaire().getNom()).trim())
                : null;

        String avecNom = "PARTENAIRE".equalsIgnoreCase(voletType) ? partenaireNom : clientNom;

        return ReunionResponse.builder()
                .id(reunion.getId())
                .projetId(projetId)
                .projetNom(projetNom)
                .demandeId(reunion.getDemande() != null ? reunion.getDemande().getId() : null)
                .voletId(volet != null ? volet.getId() : null)
                .voletType(voletType)
                .voletNom(voletNom)
                .avecNom(avecNom)
                .clientNom(clientNom)
                .partenaireNom(partenaireNom)
                .titre(reunion.getTitre())
                .description(reunion.getDescription())
                .dateDebut(reunion.getDateDebut())
                .dateFin(reunion.getDateFin())
                .timeZone(reunion.getTimeZone())
                .lienVisio(reunion.getLienVisio())
                .lieuNom(reunion.getLieuNom())
                .lieuAdresse(reunion.getLieuAdresse())
                .lieuVille(reunion.getLieuVille())
                .lieuComplement(reunion.getLieuComplement())
                .lieuLatitude(reunion.getLieuLatitude())
                .lieuLongitude(reunion.getLieuLongitude())
                .lieuModifieAt(reunion.getLieuModifieAt())
                .statut(getEffectiveMeetingStatus(reunion))
                .type(reunion.getType())
                .rappelEnvoye(reunion.getRappelEnvoye())
                .rappelMinutes(reunion.getRappelMinutes())
                .compteRendu(reunion.getCompteRendu())
                .motifAnnulation(reunion.getMotifAnnulation())
                .auteurId(reunion.getAuteur() != null ? reunion.getAuteur().getId() : null)
                .auteurNom(reunion.getAuteur() != null ? (reunion.getAuteur().getPrenom() + " " + reunion.getAuteur().getNom()) : null)
                .auteurEmail(reunion.getAuteur() != null ? reunion.getAuteur().getEmail() : null)
                .participants(participantDtos)
                .createdAt(reunion.getCreatedAt())
                .build();
    }
}
