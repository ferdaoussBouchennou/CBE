package com.spring.backend.service;

import com.spring.backend.dto.message.CreateMessageRequest;
import com.spring.backend.dto.message.MessageResponse;
import com.spring.backend.entity.Message;
import com.spring.backend.entity.MessageLecture;
import com.spring.backend.entity.Projet;
import com.spring.backend.entity.Tache;
import com.spring.backend.entity.Utilisateur;
import com.spring.backend.entity.Volet;
import com.spring.backend.repository.MessageLectureRepository;
import com.spring.backend.repository.MessageRepository;
import com.spring.backend.repository.ProjetRepository;
import com.spring.backend.repository.TacheRepository;
import com.spring.backend.repository.VoletRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class MessageService {

    private final MessageRepository messageRepository;
    private final MessageLectureRepository messageLectureRepository;
    private final ProjetRepository projetRepository;
    private final TacheRepository tacheRepository;
    private final ProjectService projectService;
    private final VoletRepository voletRepository;

    @Transactional
    public List<MessageResponse> getMessagesByProjet(Long projetId, Long requestedVoletId, Utilisateur currentUser) {
        Projet projet = projetRepository.findById(projetId)
                .orElseThrow(() -> new IllegalArgumentException("Projet introuvable"));
        projectService.verifyAccess(projet, currentUser);

        Volet volet = resolveVisibleVolet(projet, requestedVoletId, currentUser);
        if (volet != null && "CLIENT".equalsIgnoreCase(currentUser.getRole())) {
            marquerFilCommeLu(currentUser, projet);
        }

        return (volet == null ? messageRepository.findByProjetId(projetId)
                : messageRepository.findByProjetIdAndVoletId(projetId, volet.getId())).stream()
                .map(this::toResponse)
                .collect(Collectors.toList());
    }

    /**
     * Compteur de messages non lus du fil d'un projet pour l'utilisateur connecté.
     */
    @Transactional(readOnly = true)
    public long countNonLus(Long projetId, Utilisateur currentUser) {
        Projet projet = projetRepository.findById(projetId)
                .orElseThrow(() -> new IllegalArgumentException("Projet introuvable"));
        projectService.verifyAccess(projet, currentUser);

        LocalDateTime depuis = messageLectureRepository
                .findByUtilisateurIdAndProjetId(currentUser.getId(), projetId)
                .map(MessageLecture::getDerniereLectureAt)
                .orElse(null);

        Volet visibleVolet = resolveVisibleVolet(projet, null, currentUser);
        return (visibleVolet == null ? messageRepository.findByProjetId(projetId)
                : messageRepository.findByProjetIdAndVoletId(projetId, visibleVolet.getId())).stream()
                .filter(m -> m.getAuteur() == null || !m.getAuteur().getId().equals(currentUser.getId()))
                .filter(m -> depuis == null || (m.getCreatedAt() != null && m.getCreatedAt().isAfter(depuis)))
                .count();
    }

    private void marquerFilCommeLu(Utilisateur currentUser, Projet projet) {
        MessageLecture lecture = messageLectureRepository
                .findByUtilisateurIdAndProjetId(currentUser.getId(), projet.getId())
                .orElseGet(() -> MessageLecture.builder()
                        .utilisateur(currentUser)
                        .projet(projet)
                        .build());
        lecture.setDerniereLectureAt(LocalDateTime.now());
        messageLectureRepository.save(lecture);
    }

    @Transactional
    public MessageResponse createMessage(Long projetId, CreateMessageRequest request, Utilisateur currentUser) {
        Projet projet = projetRepository.findById(projetId)
                .orElseThrow(() -> new IllegalArgumentException("Projet introuvable"));
        projectService.verifyAccess(projet, currentUser);

        if ("CLOTURE".equalsIgnoreCase(projet.getStatut()) || "TERMINE".equalsIgnoreCase(projet.getStatut())) {
            throw new IllegalStateException("Le projet est clôturé, aucune publication autorisée.");
        }

        Volet volet = resolveVisibleVolet(projet, request.getVoletId(), currentUser);
        if (volet == null) throw new IllegalArgumentException("Un volet doit être précisé pour publier un message.");

        Tache tache = null;
        if (request.getTacheId() != null) {
            tache = tacheRepository.findById(request.getTacheId())
                    .orElseThrow(() -> new IllegalArgumentException("Tâche introuvable."));
            if (tache.getProjet() == null || !tache.getProjet().getId().equals(projetId)
                    || tache.getVolet() == null || !tache.getVolet().getId().equals(volet.getId())) {
                throw new SecurityException("Cette tâche n'appartient pas au volet de discussion sélectionné.");
            }
        }

        Message msg = Message.builder()
                .projet(projet)
                .volet(volet)
                .tache(tache)
                .auteur(currentUser)
                .contenu(request.getContenu().trim())
                .supprime(false)
                .build();

        Message saved = messageRepository.save(msg);
        return toResponse(saved);
    }

    private Volet resolveVisibleVolet(Projet projet, Long requestedVoletId, Utilisateur user) {
        String role = user.getRole() == null ? "ENTREPRISE" : user.getRole().toUpperCase();
        Volet volet;
        if ("CLIENT".equals(role)) {
            volet = voletRepository.findByProjetIdAndType(projet.getId(), "CLIENT")
                    .orElseThrow(() -> new IllegalArgumentException("Volet client introuvable."));
        } else if ("PARTENAIRE".equals(role)) {
            volet = voletRepository.findFirstByProjetIdAndPartenaireIdAndStatutOrderByCreatedAtDesc(
                            projet.getId(), user.getId(), "ACTIF")
                    .orElseThrow(() -> new SecurityException("Vous n'avez plus accès au volet partenaire de ce projet."));
        } else if (requestedVoletId != null) {
            volet = voletRepository.findById(requestedVoletId)
                    .orElseThrow(() -> new IllegalArgumentException("Volet introuvable."));
        } else {
            return null; // L'équipe projet peut consulter le fil complet; les tiers restent limités à leur volet.
        }
        if (volet.getProjet() == null || !volet.getProjet().getId().equals(projet.getId())
                || !"ACTIF".equalsIgnoreCase(volet.getStatut())) {
            throw new SecurityException("Ce volet est fermé ou n'appartient pas au projet.");
        }
        if (requestedVoletId != null && !requestedVoletId.equals(volet.getId())) {
            throw new SecurityException("Vous n'avez pas accès à ce volet.");
        }
        return volet;
    }

    private MessageResponse toResponse(Message m) {
        String auteurNom = "Utilisateur";
        String auteurRole = "MEMBRE";
        if (m.getAuteur() != null) {
            Utilisateur a = m.getAuteur();
            auteurNom = ((a.getPrenom() != null ? a.getPrenom() : "") + " " + (a.getNom() != null ? a.getNom() : "")).trim();
            if (auteurNom.isEmpty()) auteurNom = a.getEmail();
            auteurRole = a.getRole() != null ? a.getRole() : "MEMBRE";
        }

        return MessageResponse.builder()
                .id(m.getId())
                .projetId(m.getProjet() != null ? m.getProjet().getId() : null)
                .voletId(m.getVolet() != null ? m.getVolet().getId() : null)
                .tacheId(m.getTache() != null ? m.getTache().getId() : null)
                .auteurId(m.getAuteur() != null ? m.getAuteur().getId() : null)
                .auteurNom(auteurNom)
                .auteurRole(auteurRole)
                .contenu(m.getContenu())
                .createdAt(m.getCreatedAt())
                .build();
    }
}
