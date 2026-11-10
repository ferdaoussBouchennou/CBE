package com.spring.backend.service;

import com.spring.backend.dto.message.ConversationResponse;
import com.spring.backend.dto.message.CreateMessageRequest;
import com.spring.backend.dto.message.MessageResponse;
import com.spring.backend.dto.message.UpdateMessageRequest;
import com.spring.backend.entity.Message;
import com.spring.backend.entity.MessageLectureVolet;
import com.spring.backend.entity.Projet;
import com.spring.backend.entity.Tache;
import com.spring.backend.entity.Utilisateur;
import com.spring.backend.entity.Volet;
import com.spring.backend.repository.MessageLectureVoletRepository;
import com.spring.backend.repository.MessageRepository;
import com.spring.backend.repository.ProjetRepository;
import com.spring.backend.repository.TacheRepository;
import com.spring.backend.repository.VoletRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class MessageService {

    private final MessageRepository messageRepository;
    private final MessageLectureVoletRepository messageLectureVoletRepository;
    private final ProjetRepository projetRepository;
    private final TacheRepository tacheRepository;
    private final VoletRepository voletRepository;
    private final JournalAuditService journalAuditService;

    @Transactional
    public List<MessageResponse> getMessagesByProjet(Long projetId, Utilisateur currentUser) {
        return getMessagesByProjet(projetId, currentUser, null, true);
    }

    @Transactional
    public List<MessageResponse> getMessagesByProjet(Long projetId, Utilisateur currentUser, Long apresId, boolean marquerLu) {
        Projet projet = loadProject(projetId);
        List<Volet> threads = accessibleThreads(projet, currentUser, ThreadAction.READ);
        if (threads.isEmpty()) throw forbidden("Aucun fil de discussion ne vous est accessible.");
        if (marquerLu) {
            for (Volet thread : threads) {
                verifyThreadAccess(thread, currentUser, ThreadAction.MARK_READ);
                markRead(currentUser, thread);
            }
        }
        return threads.stream()
                .flatMap(v -> messageRepository.findConversationHistoryByVoletId(v.getId()).stream())
                .filter(m -> apresId == null || m.getId() > apresId)
                .sorted((a, b) -> compareDates(a.getCreatedAt(), b.getCreatedAt()))
                .map(this::toResponse)
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public long countNonLus(Long projetId, Utilisateur currentUser) {
        Projet projet = loadProject(projetId);
        List<Volet> threads = accessibleThreads(projet, currentUser, ThreadAction.READ);
        if (threads.isEmpty()) throw forbidden("Aucun fil de discussion ne vous est accessible.");
        return threads.stream().mapToLong(v -> countUnread(v, currentUser)).sum();
    }

    @Transactional
    public MessageResponse createMessage(Long projetId, CreateMessageRequest request, Utilisateur currentUser) {
        Projet projet = loadProject(projetId);
        Tache tache = null;
        if (request.getTacheId() != null) {
            tache = tacheRepository.findById(request.getTacheId())
                    .orElseThrow(() -> new IllegalArgumentException("Tâche introuvable."));
            if (tache.getProjet() == null || !Objects.equals(tache.getProjet().getId(), projetId)) {
                throw forbidden("Cette tâche ne fait pas partie du projet demandé.");
            }
        }

        Volet volet = tache != null && tache.getVolet() != null
                ? tache.getVolet()
                : resolveActorThread(projet, currentUser);
        verifyThreadAccess(volet, currentUser, ThreadAction.WRITE);
        if (tache != null && tache.getVolet() != null
                && !Objects.equals(tache.getVolet().getId(), volet.getId())) {
            throw forbidden("La tâche appartient à un autre fil.");
        }
        Message saved = messageRepository.save(Message.builder()
                .projet(projet)
                .volet(volet)
                .tache(tache)
                .auteur(currentUser)
                .contenu(request.getContenu().trim())
                .supprime(false)
                .build());
        return toResponse(saved);
    }

    @Transactional(readOnly = true)
    public List<ConversationResponse> listConversationsEntreprise(Utilisateur currentUser) {
        verifyEnterpriseUser(currentUser);
        List<ConversationResponse> conversations = new ArrayList<>();
        for (Projet projet : accessibleProjects(currentUser)) {
            for (Volet volet : voletRepository.findByProjetId(projet.getId())) {
                try {
                    verifyThreadAccess(volet, currentUser, ThreadAction.READ);
                    conversations.add(buildConversation(projet, volet, currentUser));
                } catch (SecurityException ignored) {
                    // L'entreprise n'expose que les fils réellement accessibles à cet utilisateur.
                }
            }
        }
        return conversations;
    }

    @Transactional
    public List<MessageResponse> getMessagesByVolet(Long voletId, Utilisateur currentUser) {
        return getMessagesByVolet(voletId, currentUser, null, true);
    }

    @Transactional
    public List<MessageResponse> getMessagesByVolet(Long voletId, Utilisateur currentUser, Long apresId, boolean marquerLu) {
        Volet volet = loadThread(voletId, currentUser, ThreadAction.READ);
        if (marquerLu) {
            verifyThreadAccess(volet, currentUser, ThreadAction.MARK_READ);
            markRead(currentUser, volet);
        }
        return messageRepository.findConversationHistoryByVoletId(voletId).stream()
                .filter(m -> apresId == null || m.getId() > apresId)
                .map(this::toResponse)
                .collect(Collectors.toList());
    }

    @Transactional
    public MessageResponse createMessageForVolet(Long voletId, CreateMessageRequest request,
            Utilisateur currentUser) {
        Volet volet = loadThread(voletId, currentUser, ThreadAction.WRITE);
        return saveMessage(volet, request, currentUser, null);
    }

    @Transactional
    public void marquerVoletLu(Utilisateur currentUser, Long voletId) {
        Volet volet = loadThread(voletId, currentUser, ThreadAction.MARK_READ);
        markRead(currentUser, volet);
    }

    @Transactional(readOnly = true)
    public long countNonLusEntreprise(Utilisateur currentUser) {
        verifyEnterpriseUser(currentUser);
        long total = 0;
        for (Projet projet : accessibleProjects(currentUser)) {
            for (Volet volet : voletRepository.findByProjetId(projet.getId())) {
                try {
                    verifyThreadAccess(volet, currentUser, ThreadAction.READ);
                    total += countUnread(volet, currentUser);
                } catch (SecurityException ignored) {
                    // Ne pas compter les fils hors périmètre même si un repository les retourne.
                }
            }
        }
        return total;
    }

    @Transactional
    public MessageResponse modifierMessage(Long messageId, UpdateMessageRequest request, Utilisateur currentUser) {
        Message message = loadMessage(messageId);
        Volet volet = verifyThreadAccess(message.getVolet(), currentUser, ThreadAction.WRITE);
        if (!Objects.equals(message.getAuteur().getId(), currentUser.getId())) {
            throw forbidden("Seul l'auteur peut modifier ce message.");
        }
        if (Boolean.TRUE.equals(message.getSupprime())) throw forbidden("Un message supprimé ne peut pas être modifié.");
        String ancienContenu = message.getContenu();
        String nouveauContenu = request.getContenu().trim();
        message.setContenu(nouveauContenu);
        message.setEditedAt(LocalDateTime.now());
        Message saved = messageRepository.save(message);
        journalAuditService.logUserAction(currentUser, volet.getProjet().getId(), volet.getId(),
                "MESSAGE_MODIFIE", "MESSAGE", messageId,
                auditDetails(currentUser, ancienContenu, nouveauContenu, null));
        return toResponse(saved);
    }

    @Transactional
    public void supprimerMessage(Long messageId, Utilisateur currentUser, String motif) {
        Message message = loadMessage(messageId);
        boolean admin = isAdmin(currentUser);
        Volet volet = verifyThreadAccess(message.getVolet(), currentUser,
                admin ? ThreadAction.MODERATE : ThreadAction.WRITE);
        if (!admin && !Objects.equals(message.getAuteur().getId(), currentUser.getId())) {
            throw forbidden("Seul l'auteur ou l'administrateur de l'entreprise peut supprimer ce message.");
        }
        if (Boolean.TRUE.equals(message.getSupprime())) return;

        String ancienContenu = message.getContenu();
        message.setSupprime(true);
        message.setSupprimePar(currentUser);
        message.setSupprimeAt(LocalDateTime.now());
        messageRepository.save(message);
        journalAuditService.logUserAction(currentUser, volet.getProjet().getId(), volet.getId(),
                "MESSAGE_SUPPRIME", "MESSAGE", messageId,
                auditDetails(currentUser, ancienContenu, null, admin ? motif : null));
    }

    /** Unique règle d'accès, utilisée par lecture, écriture, modération, compteurs et marquage lu. */
    private Volet verifyThreadAccess(Volet volet, Utilisateur user, ThreadAction action) {
        if (volet == null || volet.getProjet() == null) throw new IllegalArgumentException("Volet introuvable.");
        if (user == null || user.getId() == null) throw forbidden("Authentification requise.");

        Projet projet = volet.getProjet();
        String role = upper(user.getRole());
        String profil = upper(user.getProfil());
        String type = upper(volet.getType());
        boolean admin = "ENTREPRISE".equals(role) && "ADMIN".equals(profil);
        boolean manager = "ENTREPRISE".equals(role) && "MANAGER".equals(profil);
        boolean inThread = false;

        if (admin) {
            inThread = sameCompany(projet, user);
            if (action == ThreadAction.WRITE) throw forbidden("L'administrateur consulte les fils en lecture seule.");
        } else if (manager) {
            inThread = sameCompany(projet, user) && projet.hasManager(user.getId());
        } else if ("CLIENT".equals(role)) {
            inThread = "CLIENT".equals(type) && projet.getClient() != null
                    && Objects.equals(projet.getClient().getId(), user.getId());
        } else if ("PARTENAIRE".equals(role)) {
            inThread = "PARTENAIRE".equals(type) && volet.getPartenaire() != null
                    && Objects.equals(volet.getPartenaire().getId(), user.getId());
        }

        if (!inThread) throw forbidden("Vous n'êtes pas participant à ce fil de discussion.");
        if (action == ThreadAction.MODERATE && !admin) {
            throw forbidden("La modération des messages est réservée à l'administrateur.");
        }
        if ((action == ThreadAction.WRITE || action == ThreadAction.MODERATE)
                && isThreadClosed(projet, volet)) {
            throw forbidden("Ce fil est fermé ou son projet est clôturé; il est en lecture seule.");
        }
        return volet;
    }

    private Volet loadThread(Long voletId, Utilisateur user, ThreadAction action) {
        Volet volet = voletRepository.findById(voletId)
                .orElseThrow(() -> new IllegalArgumentException("Volet introuvable."));
        return verifyThreadAccess(volet, user, action);
    }

    private List<Volet> accessibleThreads(Projet projet, Utilisateur user, ThreadAction action) {
        List<Volet> threads = new ArrayList<>();
        for (Volet volet : voletRepository.findByProjetId(projet.getId())) {
            try {
                verifyThreadAccess(volet, user, action);
                threads.add(volet);
            } catch (SecurityException ignored) {
                // Les fils non participants sont exclus de la réponse projet.
            }
        }
        return threads;
    }

    private Volet resolveActorThread(Projet projet, Utilisateur user) {
        String role = upper(user != null ? user.getRole() : null);
        if ("CLIENT".equals(role)) {
            return voletRepository.findByProjetIdAndType(projet.getId(), "CLIENT")
                    .orElseThrow(() -> new IllegalArgumentException("Volet client introuvable."));
        }
        if ("PARTENAIRE".equals(role)) {
            return voletRepository.findFirstByProjetIdAndPartenaireIdAndStatutOrderByCreatedAtDesc(
                            projet.getId(), user.getId(), "ACTIF")
                    .orElseThrow(() -> forbidden("Aucun volet partenaire ne vous est rattaché à ce projet."));
        }
        if ("ENTREPRISE".equals(role) && "MANAGER".equals(upper(user.getProfil()))) {
            return voletRepository.findByProjetIdAndType(projet.getId(), "CLIENT")
                    .orElseThrow(() -> new IllegalArgumentException("Volet client introuvable."));
        }
        throw forbidden("L'administrateur ne peut pas envoyer de message.");
    }

    private MessageResponse saveMessage(Volet volet, CreateMessageRequest request, Utilisateur author, Tache tache) {
        Message msg = Message.builder().projet(volet.getProjet()).volet(volet).tache(tache)
                .auteur(author).contenu(request.getContenu().trim()).supprime(false).build();
        return toResponse(messageRepository.save(msg));
    }

    private long countUnread(Volet volet, Utilisateur user) {
        LocalDateTime since = messageLectureVoletRepository
                .findByUtilisateurIdAndVoletId(user.getId(), volet.getId())
                .map(MessageLectureVolet::getDerniereLectureAt).orElse(null);
        return messageRepository.findByVoletId(volet.getId()).stream()
                .filter(m -> m.getAuteur() == null || !Objects.equals(m.getAuteur().getId(), user.getId()))
                .filter(m -> since == null || (m.getCreatedAt() != null && m.getCreatedAt().isAfter(since)))
                .count();
    }

    private void markRead(Utilisateur user, Volet volet) {
        MessageLectureVolet lecture = messageLectureVoletRepository
                .findByUtilisateurIdAndVoletId(user.getId(), volet.getId())
                .orElseGet(() -> MessageLectureVolet.builder().utilisateur(user).volet(volet).build());
        lecture.setDerniereLectureAt(LocalDateTime.now());
        messageLectureVoletRepository.save(lecture);
    }

    private ConversationResponse buildConversation(Projet projet, Volet volet, Utilisateur user) {
        List<Message> fil = messageRepository.findConversationHistoryByVoletId(volet.getId());
        Message last = fil.isEmpty() ? null : fil.get(fil.size() - 1);
        Utilisateur interlocuteur = "PARTENAIRE".equalsIgnoreCase(volet.getType())
                ? volet.getPartenaire() : projet.getClient();
        return ConversationResponse.builder().projetId(projet.getId()).projetCode(projet.getCode())
                .projetNom(projet.getNom()).projetStatut(projet.getStatut()).voletId(volet.getId())
                .voletType(volet.getType()).voletStatut(volet.getStatut())
                .interlocuteurId(interlocuteur != null ? interlocuteur.getId() : null)
                .interlocuteurNom(fullName(interlocuteur)).interlocuteurRole(interlocuteur != null ? interlocuteur.getRole() : null)
                .dernierMessage(last != null ? toResponse(last).getContenu() : null)
                .dernierMessageAt(last != null ? last.getCreatedAt() : null)
                .dernierMessageAuteurNom(last != null ? fullName(last.getAuteur()) : null)
                .nonLus(countUnread(volet, user)).build();
    }

    private Projet loadProject(Long projetId) {
        return projetRepository.findById(projetId)
                .orElseThrow(() -> new IllegalArgumentException("Projet introuvable."));
    }

    private Message loadMessage(Long id) {
        return messageRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Message introuvable."));
    }

    private List<Projet> accessibleProjects(Utilisateur user) {
        if ("MANAGER".equals(upper(user.getProfil()))) {
            return projetRepository.findByManagerIdOrderByCreatedAtDesc(user.getId());
        }
        return projetRepository.findByEntrepriseIdOrderByCreatedAtDesc(user.getEntreprise().getId());
    }

    private void verifyEnterpriseUser(Utilisateur user) {
        if (user == null || user.getEntreprise() == null || !"ENTREPRISE".equals(upper(user.getRole()))
                || !("ADMIN".equals(upper(user.getProfil())) || "MANAGER".equals(upper(user.getProfil())))) {
            throw forbidden("Accès réservé à un manager ou à un administrateur.");
        }
    }

    private boolean sameCompany(Projet projet, Utilisateur user) {
        return projet.getEntreprise() != null && user.getEntreprise() != null
                && Objects.equals(projet.getEntreprise().getId(), user.getEntreprise().getId());
    }

    private boolean isAdmin(Utilisateur user) {
        return user != null && "ENTREPRISE".equals(upper(user.getRole())) && "ADMIN".equals(upper(user.getProfil()));
    }

    private boolean isThreadClosed(Projet projet, Volet volet) {
        String projectStatus = upper(projet.getStatut());
        String voletStatus = upper(volet.getStatut());
        return List.of("CLOTURE", "TERMINE", "ARCHIVE", "CLOSED").contains(projectStatus)
                || List.of("FERME", "CLOTURE", "ARCHIVE", "CLOSED").contains(voletStatus)
                || volet.getClosedAt() != null;
    }

    private MessageResponse toResponse(Message message) {
        Utilisateur auteur = message.getAuteur();
        boolean deleted = Boolean.TRUE.equals(message.getSupprime());
        return MessageResponse.builder().id(message.getId())
                .projetId(message.getProjet() != null ? message.getProjet().getId() : null)
                .voletId(message.getVolet() != null ? message.getVolet().getId() : null)
                .tacheId(message.getTache() != null ? message.getTache().getId() : null)
                .auteurId(auteur != null ? auteur.getId() : null)
                .auteurNom(fullName(auteur)).auteurRole(auteur != null ? auteur.getRole() : "MEMBRE")
                .contenu(deleted ? "Message supprimé" : message.getContenu())
                .createdAt(message.getCreatedAt()).editedAt(message.getEditedAt()).supprime(deleted).build();
    }

    private String auditDetails(Utilisateur actor, String oldContent, String newContent, String motif) {
        return "{\"acteurRole\":\"" + json(upper(actor.getProfil()).isEmpty() ? actor.getRole() : actor.getProfil())
                + "\",\"ancienContenu\":" + jsonValue(oldContent)
                + (newContent != null ? ",\"nouveauContenu\":" + jsonValue(newContent) : "")
                + (motif != null && !motif.isBlank() ? ",\"motif\":" + jsonValue(motif.trim()) : "") + "}";
    }

    private String jsonValue(String value) { return value == null ? "null" : "\"" + json(value) + "\""; }
    private String json(String value) {
        return value == null ? "" : value.replace("\\", "\\\\").replace("\"", "\\\"")
                .replace("\r", "\\r").replace("\n", "\\n").replace("\t", "\\t");
    }
    private String fullName(Utilisateur user) {
        if (user == null) return null;
        String name = ((user.getPrenom() != null ? user.getPrenom() : "") + " "
                + (user.getNom() != null ? user.getNom() : "")).trim();
        return name.isEmpty() ? user.getEmail() : name;
    }
    private int compareDates(LocalDateTime a, LocalDateTime b) {
        if (a == null) return b == null ? 0 : -1;
        return b == null ? 1 : a.compareTo(b);
    }
    private String upper(String value) { return value == null ? "" : value.toUpperCase(); }
    private SecurityException forbidden(String message) { return new SecurityException(message); }

    private enum ThreadAction { READ, MARK_READ, WRITE, MODERATE }
}
