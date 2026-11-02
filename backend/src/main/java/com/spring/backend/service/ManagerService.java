package com.spring.backend.service;

import com.spring.backend.dto.manager.CreateManagerRequest;
import com.spring.backend.dto.manager.ManagerResponse;
import com.spring.backend.dto.manager.UpdateManagerRequest;
import com.spring.backend.entity.Entreprise;
import com.spring.backend.entity.Projet;
import com.spring.backend.entity.Utilisateur;
import com.spring.backend.repository.ProjetRepository;
import com.spring.backend.repository.UtilisateurRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.util.List;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
public class ManagerService {

    private final UtilisateurRepository utilisateurRepository;
    private final ProjetRepository projetRepository;
    private final PasswordEncoder passwordEncoder;
    private final EmailService emailService;
    private final JournalAuditService journalAuditService;

    private static final String CHAR_LOWER = "abcdefghjkmnpqrstuvwxyz";
    private static final String CHAR_UPPER = "ABCDEFGHJKMNPQRSTUVWXYZ";
    private static final String NUMBER = "23456789";
    private static final String SPECIAL = "!@#$%&*";
    private static final String ALL_CHARS = CHAR_LOWER + CHAR_UPPER + NUMBER + SPECIAL;
    private static final SecureRandom RANDOM = new SecureRandom();

    /**
     * Crée un nouveau compte manager rattaché à l'entreprise de l'administrateur.
     */
    @Transactional
    public ManagerResponse createManager(Utilisateur admin, CreateManagerRequest request) {
        verifyAdminAccess(admin);

        Entreprise entreprise = admin.getEntreprise();
        if (entreprise == null) {
            throw new IllegalStateException("L'administrateur n'est rattaché à aucune entreprise.");
        }

        // 1. Résolution Nom et Prénom
        String nom = request.getNom() != null ? request.getNom().trim() : "";
        String prenom = request.getPrenom() != null ? request.getPrenom().trim() : "";

        if (nom.isBlank() && prenom.isBlank()) {
            if (request.getIntitule() != null && !request.getIntitule().trim().isBlank()) {
                String full = request.getIntitule().trim();
                String[] parts = full.split("\\s+", 2);
                prenom = parts[0];
                nom = parts.length > 1 ? parts[1] : "Manager";
            } else {
                throw new IllegalArgumentException("Le nom ou l'intitulé du manager est obligatoire.");
            }
        } else if (nom.isBlank()) {
            nom = "Manager";
        } else if (prenom.isBlank()) {
            prenom = "Collaborateur";
        }

        String email = request.getEmail() != null ? request.getEmail().trim().toLowerCase() : "";
        if (email.isBlank()) {
            throw new IllegalArgumentException("L'adresse email est obligatoire.");
        }
        if (utilisateurRepository.existsByEmail(email)) {
            throw new IllegalArgumentException("Cet email est déjà utilisé par un autre compte.");
        }

        // 3. Génération du mot de passe temporaire sécurisé
        String rawPassword = request.getMotDePasse();
        if (rawPassword == null || rawPassword.isBlank()) {
            rawPassword = generateSecureTemporaryPassword();
        }

        Utilisateur manager = Utilisateur.builder()
                .entreprise(entreprise)
                .email(email)
                .motDePasseHash(passwordEncoder.encode(rawPassword))
                .nom(nom)
                .prenom(prenom)
                .telephone(request.getTelephone() != null ? request.getTelephone().trim() : null)
                .role("ENTREPRISE")
                .profil("MANAGER")
                .actif(true)
                .mustChangePassword(true)
                .mdpTempExpireAt(LocalDateTime.now().plusDays(7))
                .createdBy(admin.getId())
                .build();

        manager = utilisateurRepository.save(manager);

        // 4. Assignation optionnelle au projet sélectionné
        if (request.getProjetId() != null) {
            final Utilisateur savedManager = manager;
            projetRepository.findByIdAndEntrepriseId(request.getProjetId(), entreprise.getId()).ifPresent(projet -> {
                projet.setManager(savedManager);
                projetRepository.save(projet);
            });
        }

        // 5. Envoi email d'invitation avec identifiants
        emailService.sendManagerCredentials(
                manager.getEmail(),
                manager.getPrenom() + " " + manager.getNom(),
                rawPassword,
                entreprise.getNom()
        );

        journalAuditService.logUserAction(admin, request.getProjetId(), null, "MANAGER_CREE", "MANAGER",
                manager.getId(), manager.getPrenom() + " " + manager.getNom() + " — " + manager.getEmail());

        ManagerResponse response = toManagerResponse(manager);
        response.setTempPassword(rawPassword);
        return response;
    }

    /**
     * Liste tous les managers de l'entreprise avec recherche et filtre d'activité.
     */
    @Transactional(readOnly = true)
    public List<ManagerResponse> getAllManagers(Utilisateur admin, String search, Boolean actif) {
        verifyAdminAccess(admin);
        Long entrepriseId = admin.getEntreprise().getId();

        List<Utilisateur> managers = utilisateurRepository.findByEntrepriseIdAndProfilOrderByCreatedAtDesc(entrepriseId, "MANAGER");

        return managers.stream()
                .filter(m -> {
                    if (actif != null && !actif.equals(m.getActif())) {
                        return false;
                    }
                    if (search != null && !search.trim().isEmpty()) {
                        String s = search.trim().toLowerCase();
                        boolean matchNom = m.getNom() != null && m.getNom().toLowerCase().contains(s);
                        boolean matchPrenom = m.getPrenom() != null && m.getPrenom().toLowerCase().contains(s);
                        boolean matchEmail = m.getEmail() != null && m.getEmail().toLowerCase().contains(s);
                        boolean matchTel = m.getTelephone() != null && m.getTelephone().toLowerCase().contains(s);
                        return matchNom || matchPrenom || matchEmail || matchTel;
                    }
                    return true;
                })
                .map(this::toManagerResponse)
                .collect(Collectors.toList());
    }

    /**
     * Récupère un manager par son ID.
     */
    @Transactional(readOnly = true)
    public ManagerResponse getManagerById(Utilisateur admin, Long id) {
        verifyAdminAccess(admin);
        Utilisateur manager = findManagerOrThrow(admin, id);
        return toManagerResponse(manager);
    }

    /**
     * Met à jour les informations d'un manager.
     */
    @Transactional
    public ManagerResponse updateManager(Utilisateur admin, Long id, UpdateManagerRequest request) {
        verifyAdminAccess(admin);
        Utilisateur manager = findManagerOrThrow(admin, id);

        String nom = request.getNom() != null ? request.getNom().trim() : "";
        String prenom = request.getPrenom() != null ? request.getPrenom().trim() : "";

        if (nom.isBlank() && prenom.isBlank() && request.getIntitule() != null && !request.getIntitule().trim().isBlank()) {
            String full = request.getIntitule().trim();
            String[] parts = full.split("\\s+", 2);
            prenom = parts[0];
            nom = parts.length > 1 ? parts[1] : "Manager";
        }

        if (!nom.isBlank()) manager.setNom(nom);
        if (!prenom.isBlank()) manager.setPrenom(prenom);

        if (request.getEmail() != null && !request.getEmail().trim().isBlank()) {
            String newEmail = request.getEmail().trim().toLowerCase();
            if (!newEmail.equalsIgnoreCase(manager.getEmail()) && utilisateurRepository.existsByEmail(newEmail)) {
                throw new IllegalArgumentException("Cet email est déjà utilisé par un autre compte.");
            }
            manager.setEmail(newEmail);
        }

        if (request.getTelephone() != null) {
            manager.setTelephone(request.getTelephone().trim());
        }

        // Assignation éventuelle au projet
        if (request.getProjetId() != null) {
            final Utilisateur m = manager;
            projetRepository.findByIdAndEntrepriseId(request.getProjetId(), admin.getEntreprise().getId()).ifPresent(p -> {
                p.setManager(m);
                projetRepository.save(p);
            });
        }

        Utilisateur saved = utilisateurRepository.save(manager);
        journalAuditService.logUserAction(admin, request.getProjetId(), null, "MANAGER_MODIFIE", "MANAGER",
                saved.getId(), saved.getPrenom() + " " + saved.getNom() + " — " + saved.getEmail());
        return toManagerResponse(saved);
    }

    /**
     * Active ou désactive un compte manager (PATCH /api/managers/{id}/status).
     */
    @Transactional
    public ManagerResponse updateManagerStatus(Utilisateur admin, Long id, boolean actif) {
        verifyAdminAccess(admin);
        Utilisateur manager = findManagerOrThrow(admin, id);

        manager.setActif(actif);
        manager = utilisateurRepository.save(manager);
        journalAuditService.logUserAction(admin, null, null, "MANAGER_STATUT", "MANAGER",
                manager.getId(), manager.getPrenom() + " " + manager.getNom()
                        + " → " + (actif ? "actif" : "inactif"));
        return toManagerResponse(manager);
    }

    /**
     * Réinitialise le mot de passe d'un manager et lui renvoie un nouveau mot de passe temporaire.
     */
    @Transactional
    public ManagerResponse resetPassword(Utilisateur admin, Long id) {
        verifyAdminAccess(admin);
        Utilisateur manager = findManagerOrThrow(admin, id);

        String newTempPassword = generateSecureTemporaryPassword();
        manager.setMotDePasseHash(passwordEncoder.encode(newTempPassword));
        manager.setMustChangePassword(true);
        manager.setMdpTempExpireAt(LocalDateTime.now().plusDays(7));
        manager = utilisateurRepository.save(manager);

        emailService.sendManagerCredentials(
                manager.getEmail(),
                manager.getPrenom() + " " + manager.getNom(),
                newTempPassword,
                manager.getEntreprise().getNom()
        );

        ManagerResponse response = toManagerResponse(manager);
        response.setTempPassword(newTempPassword);
        journalAuditService.logUserAction(admin, null, null, "MANAGER_MDP_REINITIALISE", "MANAGER",
                manager.getId(), manager.getPrenom() + " " + manager.getNom() + " — " + manager.getEmail());
        return response;
    }

    /**
     * Supprime ou désactive un manager.
     */
    @Transactional
    public void deleteManager(Utilisateur admin, Long id) {
        verifyAdminAccess(admin);
        Utilisateur manager = findManagerOrThrow(admin, id);

        String cible = manager.getPrenom() + " " + manager.getNom() + " — " + manager.getEmail();
        long count = projetRepository.countByManagerId(id);
        if (count > 0) {
            // Désactivation logique pour préserver l'intégrité des projets rattachés (RG-04, RG-10)
            manager.setActif(false);
            utilisateurRepository.save(manager);
        } else {
            utilisateurRepository.delete(manager);
        }
        journalAuditService.logUserAction(admin, null, null, "MANAGER_SUPPRIME", "MANAGER", id, cible);
    }

    private Utilisateur findManagerOrThrow(Utilisateur admin, Long managerId) {
        Long entrepriseId = admin.getEntreprise().getId();
        return utilisateurRepository.findByIdAndEntrepriseIdAndProfil(managerId, entrepriseId, "MANAGER")
                .orElseThrow(() -> new IllegalArgumentException("Manager introuvable ou non autorisé (ID : " + managerId + ")."));
    }

    private void verifyAdminAccess(Utilisateur user) {
        if (user == null) {
            throw new IllegalArgumentException("Authentification requise.");
        }
        boolean isAdmin = "ENTREPRISE".equalsIgnoreCase(user.getRole()) && "ADMIN".equalsIgnoreCase(user.getProfil());
        if (!isAdmin) {
            throw new IllegalStateException("Action réservée aux administrateurs de l'entreprise.");
        }
    }

    private String generateSecureTemporaryPassword() {
        StringBuilder sb = new StringBuilder(10);
        sb.append(CHAR_LOWER.charAt(RANDOM.nextInt(CHAR_LOWER.length())));
        sb.append(CHAR_UPPER.charAt(RANDOM.nextInt(CHAR_UPPER.length())));
        sb.append(NUMBER.charAt(RANDOM.nextInt(NUMBER.length())));
        sb.append(SPECIAL.charAt(RANDOM.nextInt(SPECIAL.length())));

        for (int i = 4; i < 10; i++) {
            sb.append(ALL_CHARS.charAt(RANDOM.nextInt(ALL_CHARS.length())));
        }

        char[] chars = sb.toString().toCharArray();
        for (int i = chars.length - 1; i > 0; i--) {
            int j = RANDOM.nextInt(i + 1);
            char temp = chars[i];
            chars[i] = chars[j];
            chars[j] = temp;
        }
        return new String(chars);
    }

    public ManagerResponse toManagerResponse(Utilisateur u) {
        List<Projet> projets = projetRepository.findByManagerIdOrderByCreatedAtDesc(u.getId());
        int nb = projets.size();
        List<String> projetNoms = projets.stream().map(Projet::getNom).collect(Collectors.toList());

        String statutText;
        if (!Boolean.TRUE.equals(u.getActif())) {
            statutText = "Inactif";
        } else if (Boolean.TRUE.equals(u.getMustChangePassword())) {
            statutText = "Invitation envoyée";
        } else {
            statutText = "Actif";
        }

        return ManagerResponse.builder()
                .id(u.getId())
                .email(u.getEmail())
                .nom(u.getNom())
                .prenom(u.getPrenom())
                .telephone(u.getTelephone())
                .role(u.getRole())
                .profil(u.getProfil())
                .actif(u.getActif())
                .mustChangePassword(u.getMustChangePassword())
                .statut(statutText)
                .nbProjets(nb)
                .projets(projetNoms)
                .entrepriseId(u.getEntreprise() != null ? u.getEntreprise().getId() : null)
                .entrepriseNom(u.getEntreprise() != null ? u.getEntreprise().getNom() : null)
                .createdBy(u.getCreatedBy())
                .mdpTempExpireAt(u.getMdpTempExpireAt())
                .derniereConnexion(u.getDerniereConnexion())
                .createdAt(u.getCreatedAt())
                .updatedAt(u.getUpdatedAt())
                .build();
    }
}
