package com.spring.backend.service;

import com.spring.backend.dto.ClientRequestDto;
import com.spring.backend.dto.ClientResponseDto;
import com.spring.backend.dto.project.ProjectAssociationDto;
import com.spring.backend.entity.Utilisateur;
import com.spring.backend.repository.ProjetRepository;
import com.spring.backend.repository.UtilisateurRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class ClientService {

    private final UtilisateurRepository utilisateurRepository;
    private final ProjetRepository projetRepository;
    private final AccountInvitationService accountInvitationService;
    private final JournalAuditService journalAuditService;

    /**
     * Récupère la liste de tous les clients appartenant à l'entreprise de l'Admin connecté.
     */
    @Transactional(readOnly = true)
    public List<ClientResponseDto> getAllClients(Utilisateur currentUser) {
        return getAllClients(currentUser, false);
    }

    /**
     * @param assignable si true, le manager peut lire l'annuaire pour rattacher un client à un nouveau projet.
     *                   La page Clients reste cloisonnée aux projets qui lui sont assignés.
     */
    @Transactional(readOnly = true)
    public List<ClientResponseDto> getAllClients(Utilisateur currentUser, boolean assignable) {
        verifyEnterpriseAccess(currentUser);
        Long entrepriseId = currentUser.getEntreprise().getId();

        if (isManager(currentUser) && !assignable) {
            return projetRepository.findDistinctClientsByManagerId(currentUser.getId())
                    .stream()
                    .map(client -> toClientResponse(client, currentUser.getId()))
                    .collect(Collectors.toList());
        }

        return utilisateurRepository.findByEntrepriseIdAndRoleOrderByCreatedAtDesc(entrepriseId, "CLIENT")
                .stream()
                .map(this::toResponseDto)
                .collect(Collectors.toList());
    }

    /**
     * Récupère un client par son identifiant, avec vérification du cloisonnement d'entreprise (RG-08).
     */
    @Transactional(readOnly = true)
    public ClientResponseDto getClientById(Long clientId, Utilisateur currentUser) {
        verifyEnterpriseAccess(currentUser);
        Utilisateur client = findClientOrThrow(clientId, currentUser.getEntreprise().getId());
        assertManagerCanSeeClient(currentUser, clientId);
        return toClientResponse(client, isManager(currentUser) ? currentUser.getId() : null);
    }

    /**
     * Crée un nouveau compte client pour l'entreprise (RG-07, RG-09, RG-11).
     */
    @Transactional
    public ClientResponseDto createClient(ClientRequestDto request, Utilisateur currentUser) {
        verifyAdminAccess(currentUser);

        String email = request.getEmail().trim().toLowerCase();
        if (utilisateurRepository.existsByEmail(email)) {
            throw new IllegalArgumentException("Cet email est déjà utilisé par un autre utilisateur.");
        }

        if (request.getRaisonSociale() == null || request.getRaisonSociale().trim().isEmpty()) {
            throw new IllegalArgumentException("La raison sociale est obligatoire pour un compte client.");
        }

        Utilisateur client = Utilisateur.builder()
                .entreprise(currentUser.getEntreprise())
                .email(email)
                .motDePasseHash(null)
                .nom(request.getNom().trim())
                .prenom(request.getPrenom().trim())
                .telephone(request.getTelephone() != null ? request.getTelephone().trim() : null)
                .raisonSociale(request.getRaisonSociale().trim())
                .role("CLIENT")
                .profil(null) // STRICTEMENT NULL selon contrainte ck_utilisateur_profil
                .actif(false)
                .mustChangePassword(true)
                .mdpTempExpireAt(null)
                .createdBy(currentUser.getId())
                .build();

        Utilisateur saved = utilisateurRepository.save(client);

        boolean invitationSent = accountInvitationService.sendInvitation(currentUser, saved, "Client");

        journalAuditService.logUserAction(currentUser, null, null, "CLIENT_CREE", "CLIENT",
                saved.getId(), saved.getPrenom() + " " + saved.getNom() + " — " + saved.getEmail());

        ClientResponseDto response = toResponseDto(saved);
        response.setInvitationEnvoyee(invitationSent);
        return response;
    }

    /**
     * Met à jour les informations d'un client.
     */
    @Transactional
    public ClientResponseDto updateClient(Long clientId, ClientRequestDto request, Utilisateur currentUser) {
        verifyAdminAccess(currentUser);

        Utilisateur client = findClientOrThrow(clientId, currentUser.getEntreprise().getId());

        String email = request.getEmail().trim().toLowerCase();
        if (utilisateurRepository.existsByEmailAndIdNot(email, clientId)) {
            throw new IllegalArgumentException("Cet email est déjà utilisé par un autre utilisateur.");
        }

        if (request.getRaisonSociale() == null || request.getRaisonSociale().trim().isEmpty()) {
            throw new IllegalArgumentException("La raison sociale est obligatoire pour un compte client.");
        }

        client.setEmail(email);
        client.setNom(request.getNom().trim());
        client.setPrenom(request.getPrenom().trim());
        client.setTelephone(request.getTelephone() != null ? request.getTelephone().trim() : null);
        client.setRaisonSociale(request.getRaisonSociale().trim());

        Utilisateur updated = utilisateurRepository.save(client);
        journalAuditService.logUserAction(currentUser, null, null, "CLIENT_MODIFIE", "CLIENT",
                updated.getId(), updated.getPrenom() + " " + updated.getNom() + " — " + updated.getEmail());
        return toResponseDto(updated);
    }

    /**
     * Active ou désactive un client (Suppression logique - RG-10).
     */
    @Transactional
    public ClientResponseDto toggleClientStatus(Long clientId, Utilisateur currentUser) {
        verifyAdminAccess(currentUser);

        Utilisateur client = findClientOrThrow(clientId, currentUser.getEntreprise().getId());
        boolean newStatus = !Boolean.TRUE.equals(client.getActif());
        if (newStatus && Boolean.TRUE.equals(client.getMustChangePassword())) {
            throw new IllegalStateException("Une invitation en attente ne peut pas être activée avant le choix du mot de passe.");
        }
        client.setActif(newStatus);
        client.setSessionVersion((client.getSessionVersion() == null ? 0 : client.getSessionVersion()) + 1);

        Utilisateur updated = utilisateurRepository.save(client);
        journalAuditService.logUserAction(currentUser, null, null, "CLIENT_STATUT", "CLIENT",
                updated.getId(), updated.getPrenom() + " " + updated.getNom()
                        + " → " + (Boolean.TRUE.equals(updated.getActif()) ? "actif" : "inactif"));
        return toResponseDto(updated);
    }

    /**
     * Envoie un lien d'invitation ou de réinitialisation à un client.
     */
    @Transactional
    public ClientResponseDto resetClientPassword(Long clientId, Utilisateur currentUser) {
        verifyAdminAccess(currentUser);

        Utilisateur client = findClientOrThrow(clientId, currentUser.getEntreprise().getId());
        boolean sent = Boolean.TRUE.equals(client.getMustChangePassword()) && !Boolean.TRUE.equals(client.getActif())
                ? accountInvitationService.resendInvitation(currentUser, client, "Client")
                : accountInvitationService.sendPasswordReset(currentUser, client, "Client");
        ClientResponseDto response = toResponseDto(client);
        response.setInvitationEnvoyee(sent);
        return response;
    }

    @Transactional
    public ClientResponseDto resendInvitation(Long clientId, Utilisateur currentUser) {
        verifyAdminAccess(currentUser);
        Utilisateur client = findClientOrThrow(clientId, currentUser.getEntreprise().getId());
        boolean sent = accountInvitationService.resendInvitation(currentUser, client, "Client");
        ClientResponseDto response = toResponseDto(client);
        response.setInvitationEnvoyee(sent);
        return response;
    }

    @Transactional
    public void cancelInvitation(Long clientId, Utilisateur currentUser) {
        verifyAdminAccess(currentUser);
        accountInvitationService.cancelInvitation(currentUser, findClientOrThrow(clientId, currentUser.getEntreprise().getId()));
    }

    private Utilisateur findClientOrThrow(Long clientId, Long entrepriseId) {
        return utilisateurRepository.findByIdAndEntrepriseIdAndRole(clientId, entrepriseId, "CLIENT")
                .orElseThrow(() -> new IllegalArgumentException("Client introuvable ou vous n'avez pas accès à ce compte."));
    }

    private void verifyEnterpriseAccess(Utilisateur user) {
        if (user == null) {
            throw new IllegalStateException("Utilisateur non authentifié.");
        }
        if (user.getEntreprise() == null) {
            throw new IllegalStateException("Aucune entreprise associée à cet utilisateur.");
        }
        if (!"ENTREPRISE".equalsIgnoreCase(user.getRole())) {
            throw new SecurityException("Accès refusé : réservé aux membres de l'entreprise.");
        }
    }

    private boolean isManager(Utilisateur user) {
        return user != null && "MANAGER".equalsIgnoreCase(user.getProfil());
    }

    private void assertManagerCanSeeClient(Utilisateur user, Long clientId) {
        if (!isManager(user)) return;
        if (!projetRepository.existsByManagerIdAndClientId(user.getId(), clientId)) {
            throw new SecurityException("Accès refusé : ce client n'est rattaché à aucun de vos projets.");
        }
    }

    private void verifyAdminAccess(Utilisateur user) {
        verifyEnterpriseAccess(user);
        // RG-07 & RG-15 : Seul l'Admin gère les comptes clients
        boolean isAdmin = "ADMIN".equalsIgnoreCase(user.getProfil());
        if (!isAdmin) {
            throw new SecurityException("Accès refusé : seul l'administrateur de l'entreprise peut gérer les clients.");
        }
    }

    private ClientResponseDto toResponseDto(Utilisateur u) {
        return toClientResponse(u);
    }

    private ClientResponseDto toClientResponse(Utilisateur u) {
        return toClientResponse(u, null);
    }

    private ClientResponseDto toClientResponse(Utilisateur u, Long managerId) {
        var projets = managerId == null ? projetRepository.findActiveClientProjects(u.getId(), u.getEntreprise().getId())
                : projetRepository.findByManagerIdOrderByCreatedAtDesc(managerId).stream()
                        .filter(p -> p.getClient() != null && p.getClient().getId().equals(u.getId())).toList();
        return ClientResponseDto.builder()
                .id(u.getId())
                .email(u.getEmail())
                .nom(u.getNom())
                .prenom(u.getPrenom())
                .telephone(u.getTelephone())
                .raisonSociale(u.getRaisonSociale())
                .role(u.getRole())
                .actif(u.getActif())
                .mustChangePassword(u.getMustChangePassword())
                .statut(Boolean.TRUE.equals(u.getMustChangePassword()) && !Boolean.TRUE.equals(u.getActif()) ? "Invité" : Boolean.TRUE.equals(u.getActif()) ? "Actif" : "Désactivé")
                .entrepriseId(u.getEntreprise() != null ? u.getEntreprise().getId() : null)
                .createdBy(u.getCreatedBy())
                .mdpTempExpireAt(null)
                .createdAt(u.getCreatedAt())
                .updatedAt(u.getUpdatedAt())
                .nbProjets(projets.size())
                .projets(projets.stream().map(p -> {
                    var volet = p.getVolets().stream().filter(v -> "CLIENT".equalsIgnoreCase(v.getType())).findFirst().orElse(null);
                    return ProjectAssociationDto.builder().projetId(p.getId()).code(p.getCode()).nom(p.getNom())
                            .voletId(volet != null ? volet.getId() : null).voletStatut(volet != null ? volet.getStatut() : null).build();
                }).toList())
                .build();
    }

}
