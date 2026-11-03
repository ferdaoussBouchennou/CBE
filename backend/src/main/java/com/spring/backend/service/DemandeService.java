package com.spring.backend.service;

import com.spring.backend.dto.demande.CreateDemandeRequest;
import com.spring.backend.dto.demande.DemandeResponse;
import com.spring.backend.dto.demande.PlanifierReunionDemandeRequest;
import com.spring.backend.dto.demande.UpdateDemandeStatusRequest;
import com.spring.backend.entity.DemandeProjet;
import com.spring.backend.entity.Reunion;
import com.spring.backend.entity.ReunionParticipant;
import com.spring.backend.entity.ReunionParticipantId;
import com.spring.backend.entity.Utilisateur;
import com.spring.backend.repository.DemandeProjetRepository;
import com.spring.backend.repository.ReunionParticipantRepository;
import com.spring.backend.repository.ReunionRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class DemandeService {

    private static final Set<String> STATUTS = Set.of("EN_ATTENTE", "ACCEPTEE", "REFUSEE", "REUNION_PLANIFIEE");

    private final DemandeProjetRepository demandeProjetRepository;
    private final ReunionRepository reunionRepository;
    private final ReunionParticipantRepository reunionParticipantRepository;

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

        DemandeProjet demande = DemandeProjet.builder()
                .entreprise(currentUser.getEntreprise())
                .client(currentUser)
                .titre(request.getTitre().trim())
                .description(request.getDescription() != null ? request.getDescription().trim() : null)
                .besoin(request.getBesoin() != null ? request.getBesoin().trim() : null)
                .echeanceSouhaitee(request.getEcheanceSouhaitee())
                .statut("EN_ATTENTE")
                .build();

        return toResponse(demandeProjetRepository.save(demande));
    }

    @Transactional(readOnly = true)
    public List<DemandeResponse> list(Utilisateur currentUser) {
        if (currentUser == null || currentUser.getEntreprise() == null) {
            throw new IllegalArgumentException("Authentification requise.");
        }

        List<DemandeProjet> demandes;
        if ("CLIENT".equalsIgnoreCase(currentUser.getRole())) {
            demandes = demandeProjetRepository.findByClientIdOrderByCreatedAtDesc(currentUser.getId());
        } else if ("PARTENAIRE".equalsIgnoreCase(currentUser.getRole())) {
            throw new SecurityException("Accès non autorisé.");
        } else {
            demandes = demandeProjetRepository.findByEntrepriseIdOrderByCreatedAtDesc(
                    currentUser.getEntreprise().getId());
        }

        return demandes.stream().map(this::toResponse).collect(Collectors.toList());
    }

    @Transactional
    public DemandeResponse updateStatut(Utilisateur currentUser, Long id, UpdateDemandeStatusRequest request) {
        if (currentUser == null || currentUser.getEntreprise() == null) {
            throw new IllegalArgumentException("Authentification requise.");
        }
        String role = currentUser.getRole() != null ? currentUser.getRole().toUpperCase() : "";
        if ("CLIENT".equals(role) || "PARTENAIRE".equals(role)) {
            throw new SecurityException("Accès réservé à l'équipe CBE.");
        }

        DemandeProjet demande = demandeProjetRepository
                .findByIdAndEntrepriseId(id, currentUser.getEntreprise().getId())
                .orElseThrow(() -> new IllegalArgumentException("Demande introuvable."));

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
                .orElseThrow(() -> new IllegalArgumentException("Demande introuvable."));

        if (request.getTitre() == null || request.getTitre().trim().isBlank()) {
            throw new IllegalArgumentException("Le titre de la réunion est obligatoire.");
        }
        if (request.getDateDebut() == null) {
            throw new IllegalArgumentException("La date et heure de début sont obligatoires.");
        }

        LocalDateTime dateFin = request.getDateFin() != null
                ? request.getDateFin()
                : request.getDateDebut().plusMinutes(60);

        Reunion reunion = Reunion.builder()
                .demande(demande)
                .entreprise(demande.getEntreprise())
                .titre(request.getTitre().trim())
                .description(request.getDescription() != null ? request.getDescription().trim() : ("Cadrage suite à la demande: " + demande.getTitre()))
                .dateDebut(request.getDateDebut())
                .dateFin(dateFin)
                .lienVisio(request.getLienVisio() != null ? request.getLienVisio().trim() : null)
                .type(request.getType() != null ? request.getType() : "CONFERENCE")
                .statut("PLANIFIEE")
                .auteur(currentUser)
                .participants(new ArrayList<>())
                .build();

        Reunion saved = reunionRepository.save(reunion);

        // Client participant
        if (demande.getClient() != null) {
            reunionParticipantRepository.save(ReunionParticipant.builder()
                    .id(new ReunionParticipantId(saved.getId(), demande.getClient().getId()))
                    .reunion(saved)
                    .utilisateur(demande.getClient())
                    .reponse("EN_ATTENTE")
                    .build());
        }

        // Admin participant
        reunionParticipantRepository.save(ReunionParticipant.builder()
                .id(new ReunionParticipantId(saved.getId(), currentUser.getId()))
                .reunion(saved)
                .utilisateur(currentUser)
                .reponse("ACCEPTE")
                .build());

        demande.setStatut("REUNION_PLANIFIEE");
        if (request.getDescription() != null && !request.getDescription().trim().isBlank()) {
            demande.setCommentaire(request.getDescription().trim());
        }
        DemandeProjet updated = demandeProjetRepository.save(demande);
        return toResponse(updated);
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
                .statut(d.getStatut())
                .commentaire(d.getCommentaire())
                .clientId(client != null ? client.getId() : null)
                .clientNom(clientNom)
                .clientEmail(client != null ? client.getEmail() : null)
                .clientEntreprise(client != null ? client.getRaisonSociale() : null)
                .createdAt(d.getCreatedAt())
                .updatedAt(d.getUpdatedAt());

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
}
