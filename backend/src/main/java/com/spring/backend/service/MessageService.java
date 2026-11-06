package com.spring.backend.service;

import com.spring.backend.dto.message.CreateMessageRequest;
import com.spring.backend.dto.message.MessageResponse;
import com.spring.backend.entity.Message;
import com.spring.backend.entity.MessageLecture;
import com.spring.backend.entity.Projet;
import com.spring.backend.entity.Tache;
import com.spring.backend.entity.Utilisateur;
import com.spring.backend.repository.MessageLectureRepository;
import com.spring.backend.repository.MessageRepository;
import com.spring.backend.repository.ProjetRepository;
import com.spring.backend.repository.TacheRepository;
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

    @Transactional
    public List<MessageResponse> getMessagesByProjet(Long projetId, Utilisateur currentUser) {
        Projet projet = projetRepository.findById(projetId)
                .orElseThrow(() -> new IllegalArgumentException("Projet introuvable"));
        projectService.verifyAccess(projet, currentUser);

        if ("CLIENT".equalsIgnoreCase(currentUser.getRole())) {
            marquerFilCommeLu(currentUser, projet);
        }

        return messageRepository.findByProjetId(projetId).stream()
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

        return messageRepository.findByProjetId(projetId).stream()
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

        Tache tache = null;
        if (request.getTacheId() != null) {
            tache = tacheRepository.findById(request.getTacheId()).orElse(null);
        }

        Message msg = Message.builder()
                .projet(projet)
                .tache(tache)
                .auteur(currentUser)
                .contenu(request.getContenu().trim())
                .supprime(false)
                .build();

        Message saved = messageRepository.save(msg);
        return toResponse(saved);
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
