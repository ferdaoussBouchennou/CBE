package com.spring.backend.service;

import com.spring.backend.dto.audit.AuditResponse;
import com.spring.backend.entity.JournalAudit;
import com.spring.backend.entity.Utilisateur;
import com.spring.backend.repository.JournalAuditRepository;
import com.spring.backend.repository.ProjetRepository;
import com.spring.backend.repository.UtilisateurRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
public class JournalAuditService {

    private final JournalAuditRepository journalAuditRepository;
    private final ProjetRepository projetRepository;
    private final UtilisateurRepository utilisateurRepository;

    @Transactional(readOnly = true)
    public List<AuditResponse> getHistoriqueByProject(Utilisateur currentUser, Long projetId) {
        // Verify project belongs to user's company
        projetRepository.findByIdAndEntrepriseId(projetId, currentUser.getEntreprise().getId())
                .orElseThrow(() -> new IllegalArgumentException("Projet introuvable ou accès non autorisé."));

        return journalAuditRepository.findByProjetIdOrderByCreatedAtDesc(projetId)
                .stream()
                .map(this::toResponse)
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public List<AuditResponse> getHistoriqueEntreprise(Utilisateur currentUser) {
        return journalAuditRepository.findByEntrepriseIdOrderByCreatedAtDesc(currentUser.getEntreprise().getId())
                .stream()
                .map(this::toResponse)
                .collect(Collectors.toList());
    }

    @Transactional
    public void logAction(Long entrepriseId, Long userId, Long projetId, Long voletId,
                          String action, String entiteType, Long entiteId, String details, String ip) {
        JournalAudit audit = JournalAudit.builder()
                .entrepriseId(entrepriseId)
                .utilisateurId(userId)
                .projetId(projetId)
                .voletId(voletId)
                .action(action)
                .entiteType(entiteType)
                .entiteId(entiteId)
                .details(details)
                .ip(ip)
                .build();
        journalAuditRepository.save(audit);
    }

    private AuditResponse toResponse(JournalAudit audit) {
        String utilisateurNom = null;
        if (audit.getUtilisateurId() != null) {
            utilisateurNom = utilisateurRepository.findById(audit.getUtilisateurId())
                    .map(u -> u.getPrenom() + " " + u.getNom())
                    .orElse(null);
        }

        String projetNom = null;
        if (audit.getProjetId() != null) {
            projetNom = projetRepository.findById(audit.getProjetId())
                    .map(p -> p.getNom())
                    .orElse(null);
        }

        return AuditResponse.builder()
                .id(audit.getId())
                .action(audit.getAction())
                .entiteType(audit.getEntiteType())
                .entiteId(audit.getEntiteId())
                .details(audit.getDetails())
                .utilisateurNom(utilisateurNom)
                .projetNom(projetNom)
                .createdAt(audit.getCreatedAt())
                .ip(audit.getIp())
                .build();
    }
}
