package com.spring.backend.service;

import com.spring.backend.dto.notification.NotificationResponse;
import com.spring.backend.entity.*;
import com.spring.backend.repository.*;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class NotificationService {

    private final DemandeProjetRepository demandeProjetRepository;
    private final ReunionRepository reunionRepository;
    private final ReunionParticipantRepository reunionParticipantRepository;
    private final WorkflowEtapeRepository workflowEtapeRepository;
    private final LuMarquageRepository luMarquageRepository;
    private final TacheRepository tacheRepository;

    @Transactional(readOnly = true)
    public List<NotificationResponse> listForUser(Utilisateur currentUser) {
        List<NotificationResponse> items = new ArrayList<>();
        if (currentUser == null) return items;

        String role = currentUser.getRole() != null ? currentUser.getRole().toUpperCase() : "ENTREPRISE";

        if ("CLIENT".equals(role)) {
            // Demandes du client
            for (DemandeProjet d : demandeProjetRepository.findByClientIdOrderByCreatedAtDesc(currentUser.getId())) {
                String statut = d.getStatut() != null ? d.getStatut().toUpperCase() : "EN_ATTENTE";
                String message;
                if ("ACCEPTEE".equals(statut)) {
                    message = "Votre demande a été acceptée par l'équipe CBE.";
                } else if ("CONVERTIE_EN_PROJET".equals(statut)) {
                    message = "Votre demande a été convertie en projet.";
                } else if ("REUNION_PLANIFIEE".equals(statut)) {
                    message = "Une réunion de cadrage a été fixée pour votre demande.";
                } else if ("REFUSEE".equals(statut)) {
                    message = d.getCommentaire() != null && !d.getCommentaire().isBlank()
                            ? "Votre demande a été refusée. Motif : " + d.getCommentaire()
                            : "Votre demande a été refusée.";
                } else {
                    message = "Votre demande est en cours d'étude par l'équipe CBE.";
                }
                items.add(NotificationResponse.builder()
                        .id("demande-" + d.getId())
                        .type("DEMANDE")
                        .titre(d.getTitre())
                        .message(message)
                        .date(d.getUpdatedAt() != null ? d.getUpdatedAt() : d.getCreatedAt())
                        .demandeId(d.getId())
                        .build());
            }

            // Réunions du client (Volet client uniquement)
            for (Reunion r : reunionRepository.findByClientIdOrParticipant(currentUser.getId())) {
                if (r.getVolet() == null || !"ACTIF".equalsIgnoreCase(r.getVolet().getStatut())
                        || !"CLIENT".equalsIgnoreCase(r.getVolet().getType())) continue;
                addReunionNotifications(r, currentUser, items);
            }

            // Étapes en attente de validation
            for (WorkflowEtape e : workflowEtapeRepository.findPendingClientSteps(currentUser.getId())) {
                items.add(NotificationResponse.builder()
                        .id("etape-" + e.getId())
                        .type("ETAPE")
                        .titre(e.getNom())
                        .message("Une étape de workflow attend votre validation.")
                        .date(e.getUpdatedAt() != null ? e.getUpdatedAt() : e.getCreatedAt())
                        .projetId(e.getVolet() != null && e.getVolet().getProjet() != null ? e.getVolet().getProjet().getId() : null)
                        .build());
            }
        } else if ("PARTENAIRE".equals(role)) {
            // Réunions du partenaire (son propre volet uniquement)
            for (Reunion r : reunionRepository.findByPartenaireIdOrParticipant(currentUser.getId())) {
                if (r.getVolet() == null || !"ACTIF".equalsIgnoreCase(r.getVolet().getStatut())
                        || !"PARTENAIRE".equalsIgnoreCase(r.getVolet().getType())) continue;
                if (r.getVolet().getPartenaire() == null || !r.getVolet().getPartenaire().getId().equals(currentUser.getId())) continue;
                addReunionNotifications(r, currentUser, items);
            }
            for (WorkflowEtape e : workflowEtapeRepository.findPendingPartnerSteps(currentUser.getId())) {
                items.add(NotificationResponse.builder().id("etape-" + e.getId()).type("ETAPE")
                        .titre(e.getNom()).message("Une étape de workflow attend votre validation.")
                        .date(e.getUpdatedAt() != null ? e.getUpdatedAt() : e.getCreatedAt())
                        .projetId(e.getVolet().getProjet().getId()).build());
            }
        } else if ("ENTREPRISE".equalsIgnoreCase(currentUser.getRole())
                && currentUser.getEntreprise() != null
                && ("ADMIN".equalsIgnoreCase(currentUser.getProfil())
                    || "MANAGER".equalsIgnoreCase(currentUser.getProfil()))) {
            demandeProjetRepository.findByEntrepriseIdOrderByCreatedAtDesc(currentUser.getEntreprise().getId())
                    .stream()
                    .filter(d -> "EN_ATTENTE".equalsIgnoreCase(d.getStatut()))
                    .forEach(d -> {
                        String clientNom = "Un client";
                        if (d.getClient() != null) {
                            clientNom = ((d.getClient().getPrenom() != null ? d.getClient().getPrenom() : "") + " "
                                    + (d.getClient().getNom() != null ? d.getClient().getNom() : "")).trim();
                            if (clientNom.isBlank()) clientNom = "Un client";
                        }
                        items.add(NotificationResponse.builder()
                                .id("demande-" + d.getId())
                                .type("DEMANDE")
                                .titre(d.getTitre())
                                .message(clientNom + " a transmis une nouvelle demande.")
                                .date(d.getCreatedAt())
                                .demandeId(d.getId())
                                .build());
                    });
            // Notifications pour l'auteur de la réunion quand un participant a répondu
            for (WorkflowEtape e : workflowEtapeRepository.findExternalDecisions(currentUser.getEntreprise().getId())) {
                if (e.getDecisionPar() == null || !"ENTREPRISE".equalsIgnoreCase(currentUser.getRole())) continue;
                String actor = ((e.getDecisionPar().getPrenom() == null ? "" : e.getDecisionPar().getPrenom()) + " " + (e.getDecisionPar().getNom() == null ? "" : e.getDecisionPar().getNom())).trim();
                String decision = "REFUSER".equalsIgnoreCase(e.getDecisionAction()) ? "a rejeté" : "a validé";
                items.add(NotificationResponse.builder().id("workflow-decision-" + e.getId()).type("ETAPE")
                        .titre("Décision sur l’étape : " + e.getNom())
                        .message(actor + " " + decision + " une étape du volet.")
                        .date(e.getDecisionAt()).projetId(e.getVolet().getProjet().getId()).build());
            }

            // Notifications pour l'auteur de la réunion quand un participant a répondu
            for (Reunion r : reunionRepository.findByEntrepriseId(currentUser.getEntreprise().getId())) {
                // Les managers et collaborateurs invités doivent aussi recevoir
                // l'invitation et le rappel calculés à partir de leur réponse.
                boolean estInvite = reunionParticipantRepository
                        .findByReunionIdAndUtilisateurId(r.getId(), currentUser.getId())
                        .isPresent();
                if (estInvite) {
                    addReunionNotifications(r, currentUser, items);
                }

                if (r.getAuteur() != null && r.getAuteur().getId().equals(currentUser.getId())) {
                    for (ReunionParticipant p : r.getParticipants()) {
                        if (p.getReponse() != null && !"EN_ATTENTE".equalsIgnoreCase(p.getReponse())) {
                            String partNom = (p.getUtilisateur().getPrenom() + " " + p.getUtilisateur().getNom()).trim();
                            String actionText = "ACCEPTE".equalsIgnoreCase(p.getReponse()) ? "a accepté" : "a refusé";
                            items.add(NotificationResponse.builder()
                                    .id("reunion-rep-" + r.getId() + "-" + p.getUtilisateur().getId())
                                    .type("REUNION")
                                    .titre("Réponse : " + r.getTitre())
                                    .message(partNom + " " + actionText + " l'invitation à la réunion.")
                                    .date(r.getUpdatedAt() != null ? r.getUpdatedAt() : r.getCreatedAt())
                                    .reunionId(r.getId())
                                    .projetId(r.getProjet() != null ? r.getProjet().getId() : null)
                                    .build());
                        }
                    }
                }
            }

            for (Tache t : tacheRepository.findByAuteurIdOrderByCreatedAtDesc(currentUser.getId())) {
                if (t.getUpdatedAt() == null || t.getCreatedAt() == null
                        || !t.getUpdatedAt().isAfter(t.getCreatedAt().plusSeconds(1))) continue;
                items.add(NotificationResponse.builder()
                        .id("tache-statut-" + t.getId())
                        .type("TACHE")
                        .titre(t.getTitre())
                        .message("Le responsable a mis à jour le statut de la tâche : " + t.getStatut() + ".")
                        .date(t.getUpdatedAt())
                        .projetId(t.getProjet() != null ? t.getProjet().getId() : null)
                        .build());
            }
        }

        // Tâches assignées à l'utilisateur (client du volet client, partenaire du volet
        // partenaire) : notifier l'assignation puis les changements de statut, y compris
        // le passage à TERMINEE. Un volet fermé ne produit plus d'alerte dans cet espace.
        for (Tache t : tacheRepository.findByResponsableIdOrderByCreatedAtDesc(currentUser.getId())) {
            if (!isTaskVisibleInUserSpace(t, currentUser)) continue;

            boolean statutModifie = t.getCreatedAt() != null && t.getUpdatedAt() != null
                    && t.getUpdatedAt().isAfter(t.getCreatedAt().plusSeconds(1));
            if (statutModifie) {
                items.add(NotificationResponse.builder()
                        .id("tache-statut-" + t.getId())
                        .type("TACHE")
                        .titre(t.getTitre())
                        .message("Le statut de votre tâche a été mis à jour : " + t.getStatut() + ".")
                        .date(t.getUpdatedAt())
                        .projetId(t.getProjet() != null ? t.getProjet().getId() : null)
                        .build());
            } else if (!"TERMINEE".equalsIgnoreCase(t.getStatut())) {
                items.add(NotificationResponse.builder()
                        .id("tache-" + t.getId())
                        .type("TACHE")
                        .titre(t.getTitre())
                        .message("Une tâche vous a été assignée.")
                        .date(t.getCreatedAt())
                        .projetId(t.getProjet() != null ? t.getProjet().getId() : null)
                        .build());
            }
        }

        Set<String> lues = luMarquageRepository.findByUtilisateurId(currentUser.getId())
                .stream()
                .map(LuMarquage::getRef)
                .collect(Collectors.toSet());
        items.forEach(item -> item.setLu(lues.contains(item.getId())));

        items.removeIf(item -> !isNotificationEnabled(currentUser, item.getType()));

        items.sort(Comparator.comparing(NotificationResponse::getDate, Comparator.nullsLast(Comparator.reverseOrder())));
        return items;
    }

    private boolean isNotificationEnabled(Utilisateur user, String type) {
        if (type == null) return true;
        return switch (type.toUpperCase()) {
            case "ETAPE" -> user.getNotificationEtape() == null || user.getNotificationEtape();
            case "MESSAGE" -> user.getNotificationMessage() == null || user.getNotificationMessage();
            case "REUNION" -> user.getNotificationReunion() == null || user.getNotificationReunion();
            case "TACHE" -> user.getNotificationTache() == null || user.getNotificationTache();
            case "DEMANDE" -> user.getNotificationDemande() == null || user.getNotificationDemande();
            default -> true;
        };
    }

    private boolean isTaskVisibleInUserSpace(Tache task, Utilisateur user) {
        if (task == null || user == null || task.getProjet() == null || task.getVolet() == null) return false;
        Volet volet = task.getVolet();
        if (!"ACTIF".equalsIgnoreCase(volet.getStatut())) return false;

        String role = user.getRole() == null ? "" : user.getRole().toUpperCase();
        if ("CLIENT".equals(role)) {
            return "CLIENT".equalsIgnoreCase(volet.getType())
                    && task.getProjet().getClient() != null
                    && task.getProjet().getClient().getId().equals(user.getId());
        }
        if ("PARTENAIRE".equals(role)) {
            return "PARTENAIRE".equalsIgnoreCase(volet.getType())
                    && volet.getPartenaire() != null
                    && volet.getPartenaire().getId().equals(user.getId());
        }
        return task.getProjet().getEntreprise() != null && user.getEntreprise() != null
                && task.getProjet().getEntreprise().getId().equals(user.getEntreprise().getId());
    }

    private void addReunionNotifications(Reunion r, Utilisateur currentUser, List<NotificationResponse> items) {
        ReunionParticipant me = reunionParticipantRepository
                .findByReunionIdAndUtilisateurId(r.getId(), currentUser.getId())
                .orElse(null);

        String maReponse = me != null ? me.getReponse() : null;

        // Notification d'invitation (si EN_ATTENTE et réunion non annulée)
        if ("PLANIFIEE".equalsIgnoreCase(r.getStatut()) && "EN_ATTENTE".equalsIgnoreCase(maReponse)) {
            String formatType = "PRESENTIEL".equalsIgnoreCase(r.getType()) ? "en présentiel" : "en ligne";
            String infoLieu = "PRESENTIEL".equalsIgnoreCase(r.getType())
                    ? " à " + java.util.stream.Stream.of(r.getLieuNom(), r.getLieuAdresse(), r.getLieuVille())
                        .filter(value -> value != null && !value.isBlank()).collect(java.util.stream.Collectors.joining(", "))
                    : "";
            items.add(NotificationResponse.builder()
                    .id("reunion-invit-" + r.getId())
                    .type("REUNION")
                    .titre("Invitation : " + r.getTitre())
                    .message("Vous êtes invité à une réunion " + formatType + infoLieu + " sur " + (r.getProjet() != null ? r.getProjet().getNom() : "votre projet") + ".")
                    .date(r.getCreatedAt())
                    .reunionId(r.getId())
                    .projetId(r.getProjet() != null ? r.getProjet().getId() : null)
                    .build());
        }

        if (me != null && r.getLieuModifieAt() != null
                && "PRESENTIEL".equalsIgnoreCase(r.getType())
                && "PLANIFIEE".equalsIgnoreCase(r.getStatut())
                && !"REFUSE".equalsIgnoreCase(maReponse)) {
            String nouveauLieu = java.util.stream.Stream.of(r.getLieuNom(), r.getLieuAdresse(), r.getLieuVille(), r.getLieuComplement())
                    .filter(value -> value != null && !value.isBlank()).collect(java.util.stream.Collectors.joining(", "));
            items.add(NotificationResponse.builder()
                    .id("reunion-lieu-" + r.getId() + "-" + r.getLieuModifieAt().toEpochSecond(java.time.ZoneOffset.UTC))
                    .type("REUNION")
                    .titre("Lieu de réunion modifié : " + r.getTitre())
                    .message("Le nouveau lieu est : " + nouveauLieu + ".")
                    .date(r.getLieuModifieAt())
                    .reunionId(r.getId())
                    .projetId(r.getProjet() != null ? r.getProjet().getId() : null)
                    .build());
        }

        // Notification d'annulation
        if ("ANNULEE".equalsIgnoreCase(r.getStatut())) {
            items.add(NotificationResponse.builder()
                    .id("reunion-annul-" + r.getId())
                    .type("REUNION")
                    .titre("Annulation : " + r.getTitre())
                    .message("La réunion « " + r.getTitre() + " » a été annulée." + (r.getMotifAnnulation() != null && !r.getMotifAnnulation().isBlank() ? " Motif : " + r.getMotifAnnulation() : ""))
                    .date(r.getUpdatedAt() != null ? r.getUpdatedAt() : r.getCreatedAt())
                    .reunionId(r.getId())
                    .projetId(r.getProjet() != null ? r.getProjet().getId() : null)
                    .build());
        }

        // Notification de rappel (si rappel déclenché et participant n'a pas refusé)
        if (me != null && Boolean.TRUE.equals(me.getRappelNotificationEnvoye())
                && !"REFUSE".equalsIgnoreCase(maReponse) && "PLANIFIEE".equalsIgnoreCase(r.getStatut())) {
            String lieuInfo = "PRESENTIEL".equalsIgnoreCase(r.getType())
                    ? ("Lieu : " + (r.getLieuNom() != null ? r.getLieuNom() : "") + " (" + (r.getLieuVille() != null ? r.getLieuVille() : "") + ")")
                    : ("Lien : " + (r.getLienVisio() != null ? r.getLienVisio() : "disponible"));

            items.add(NotificationResponse.builder()
                    .id("reunion-rappel-" + r.getId())
                    .type("REUNION")
                    .titre("Rappel : " + r.getTitre())
                    .message("Rappel : votre réunion débute prochainement. " + lieuInfo)
                    .date(r.getDateDebut().minusMinutes(r.getRappelMinutes() != null ? r.getRappelMinutes() : 60))
                    .reunionId(r.getId())
                    .projetId(r.getProjet() != null ? r.getProjet().getId() : null)
                    .build());
        }
    }

    /**
     * Marque une notification de l'utilisateur connecté comme lue.
     * Seules les notifications de cet utilisateur peuvent être marquées (sinon 403).
     */
    @Transactional
    public void marquerLu(Utilisateur currentUser, String notificationId) {
        NotificationResponse target = listForUser(currentUser).stream()
                .filter(n -> notificationId != null && notificationId.equals(n.getId()))
                .findFirst()
                .orElseThrow(() -> new SecurityException("Notification introuvable ou non accessible."));

        enregistrerMarquage(currentUser, target);
    }

    /**
     * Marque toutes les notifications de l'utilisateur connecté comme lues.
     * @return le nombre de notifications nouvellement marquées.
     */
    @Transactional
    public int marquerToutLu(Utilisateur currentUser) {
        int count = 0;
        for (NotificationResponse n : listForUser(currentUser)) {
            if (enregistrerMarquage(currentUser, n)) {
                count++;
            }
        }
        return count;
    }

    private boolean enregistrerMarquage(Utilisateur currentUser, NotificationResponse notification) {
        if (notification == null || notification.getId() == null) return false;
        String type = notification.getType() != null ? notification.getType() : "NOTIFICATION";
        if (luMarquageRepository
                .findByUtilisateurIdAndTypeAndRef(currentUser.getId(), type, notification.getId())
                .isPresent()) {
            return false;
        }
        luMarquageRepository.save(LuMarquage.builder()
                .utilisateur(currentUser)
                .type(type)
                .ref(notification.getId())
                .build());
        return true;
    }
}
