package com.spring.backend.service;

import com.spring.backend.dto.ClientRequestDto;
import com.spring.backend.dto.ClientResponseDto;
import com.spring.backend.entity.Utilisateur;
import com.spring.backend.repository.ProjetRepository;
import com.spring.backend.repository.UtilisateurRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.util.List;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class ClientService {

    private final UtilisateurRepository utilisateurRepository;
    private final ProjetRepository projetRepository;
    private final PasswordEncoder passwordEncoder;
    private final EmailService emailService;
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
                    .map(this::toResponseDto)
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
        return toResponseDto(client);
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

        // Génération ou utilisation du mot de passe temporaire (RG-09)
        String rawPassword = (request.getMotDePasse() != null && !request.getMotDePasse().trim().isEmpty())
                ? request.getMotDePasse().trim()
                : generateRandomPassword();

        Utilisateur client = Utilisateur.builder()
                .entreprise(currentUser.getEntreprise())
                .email(email)
                .motDePasseHash(passwordEncoder.encode(rawPassword))
                .nom(request.getNom().trim())
                .prenom(request.getPrenom().trim())
                .telephone(request.getTelephone() != null ? request.getTelephone().trim() : null)
                .raisonSociale(request.getRaisonSociale().trim())
                .role("CLIENT")
                .profil(null) // STRICTEMENT NULL selon contrainte ck_utilisateur_profil
                .actif(true)
                .mustChangePassword(true) // RG-09 : changement obligatoire à la première connexion
                .mdpTempExpireAt(LocalDateTime.now().plusDays(7)) // RG-09 : expiration dans 7 jours
                .createdBy(currentUser.getId())
                .build();

        Utilisateur saved = utilisateurRepository.save(client);

        if (request.getProjetId() != null) {
            projetRepository.findByIdAndEntrepriseId(request.getProjetId(), currentUser.getEntreprise().getId())
                    .ifPresent(projet -> {
                        projet.setClient(saved);
                        projetRepository.save(projet);
                    });
        }

        emailService.sendClientCredentials(
                saved.getEmail(),
                saved.getPrenom() + " " + saved.getNom(),
                rawPassword,
                currentUser.getEntreprise().getNom()
        );

        journalAuditService.logUserAction(currentUser, request.getProjetId(), null, "CLIENT_CREE", "CLIENT",
                saved.getId(), saved.getPrenom() + " " + saved.getNom() + " — " + saved.getEmail());

        return toResponseDtoWithTempPassword(saved, rawPassword);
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
        client.setActif(newStatus);

        Utilisateur updated = utilisateurRepository.save(client);
        journalAuditService.logUserAction(currentUser, null, null, "CLIENT_STATUT", "CLIENT",
                updated.getId(), updated.getPrenom() + " " + updated.getNom()
                        + " → " + (Boolean.TRUE.equals(updated.getActif()) ? "actif" : "inactif"));
        return toResponseDto(updated);
    }

    /**
     * Réinitialise le mot de passe temporaire d'un client (RG-09).
     */
    @Transactional
    public ClientResponseDto resetClientPassword(Long clientId, Utilisateur currentUser) {
        verifyAdminAccess(currentUser);

        Utilisateur client = findClientOrThrow(clientId, currentUser.getEntreprise().getId());
        String newTempPassword = generateRandomPassword();

        client.setMotDePasseHash(passwordEncoder.encode(newTempPassword));
        client.setMustChangePassword(true);
        client.setMdpTempExpireAt(LocalDateTime.now().plusDays(7));

        Utilisateur updated = utilisateurRepository.save(client);

        emailService.sendClientCredentials(
                updated.getEmail(),
                updated.getPrenom() + " " + updated.getNom(),
                newTempPassword,
                currentUser.getEntreprise().getNom()
        );

        journalAuditService.logUserAction(currentUser, null, null, "CLIENT_MDP_REINITIALISE", "CLIENT",
                updated.getId(), updated.getPrenom() + " " + updated.getNom() + " — " + updated.getEmail());

        return toResponseDtoWithTempPassword(updated, newTempPassword);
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
        return toResponseDtoWithTempPassword(u, null);
    }

    private ClientResponseDto toResponseDtoWithTempPassword(Utilisateur u, String tempPassword) {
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
                .entrepriseId(u.getEntreprise() != null ? u.getEntreprise().getId() : null)
                .createdBy(u.getCreatedBy())
                .mdpTempExpireAt(u.getMdpTempExpireAt())
                .createdAt(u.getCreatedAt())
                .updatedAt(u.getUpdatedAt())
                .nbProjets((int) projetRepository.countByClientId(u.getId()))
                .tempPassword(tempPassword)
                .build();
    }

    private String generateRandomPassword() {
        String chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
        SecureRandom random = new SecureRandom();
        StringBuilder sb = new StringBuilder("Cbe-");
        for (int i = 0; i < 6; i++) {
            sb.append(chars.charAt(random.nextInt(chars.length())));
        }
        sb.append("!");
        return sb.toString();
    }
}
