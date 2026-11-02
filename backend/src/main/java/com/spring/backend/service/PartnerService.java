package com.spring.backend.service;

import com.spring.backend.dto.partner.CreatePartnerRequest;
import com.spring.backend.dto.partner.PartnerResponse;
import com.spring.backend.dto.partner.UpdatePartnerRequest;
import com.spring.backend.entity.Entreprise;
import com.spring.backend.entity.Utilisateur;
import com.spring.backend.repository.ProjetRepository;
import com.spring.backend.repository.UtilisateurRepository;
import com.spring.backend.repository.VoletRepository;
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
public class PartnerService {

    private final UtilisateurRepository utilisateurRepository;
    private final ProjetRepository projetRepository;
    private final VoletRepository voletRepository;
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
     * Crée un nouveau compte partenaire rattaché à l'entreprise de l'administrateur.
     */
    @Transactional
    public PartnerResponse createPartner(Utilisateur admin, CreatePartnerRequest request) {
        verifyAdminAccess(admin);

        String email = request.getEmail().trim().toLowerCase();
        if (utilisateurRepository.existsByEmail(email)) {
            throw new IllegalArgumentException("Cet email est déjà utilisé par un autre compte.");
        }

        Entreprise entreprise = admin.getEntreprise();
        if (entreprise == null) {
            throw new IllegalStateException("L'administrateur n'est rattaché à aucune entreprise.");
        }

        // Générer ou récupérer le mot de passe temporaire
        String rawPassword = request.getMotDePasse();
        if (rawPassword == null || rawPassword.isBlank()) {
            rawPassword = generateSecureTemporaryPassword();
        }

        Utilisateur partner = Utilisateur.builder()
                .entreprise(entreprise)
                .email(email)
                .motDePasseHash(passwordEncoder.encode(rawPassword))
                .nom(request.getNom().trim())
                .prenom(request.getPrenom().trim())
                .telephone(request.getTelephone() != null ? request.getTelephone().trim() : null)
                .raisonSociale(request.getRaisonSociale().trim())
                .role("PARTENAIRE")
                .profil(null) // Doit être null pour PARTENAIRE (contrainte ck_utilisateur_profil)
                .actif(true)
                .mustChangePassword(true) // Forcer le changement à la première connexion
                .mdpTempExpireAt(LocalDateTime.now().plusDays(7))
                .createdBy(admin.getId())
                .build();

        partner = utilisateurRepository.save(partner);

        if (request.getProjetId() != null) {
            final Utilisateur savedPartner = partner;
            voletRepository.findByProjetIdAndType(request.getProjetId(), "PARTENAIRE").ifPresent(volet -> {
                if (volet.getProjet() != null
                        && volet.getProjet().getEntreprise() != null
                        && volet.getProjet().getEntreprise().getId().equals(entreprise.getId())) {
                    volet.setPartenaire(savedPartner);
                    voletRepository.save(volet);
                }
            });
        }

        emailService.sendPartnerCredentials(
                partner.getEmail(),
                partner.getPrenom() + " " + partner.getNom(),
                rawPassword,
                entreprise.getNom()
        );

        journalAuditService.logUserAction(admin, request.getProjetId(), null, "PARTENAIRE_CREE", "PARTENAIRE",
                partner.getId(), partner.getPrenom() + " " + partner.getNom() + " — " + partner.getEmail());

        PartnerResponse response = toPartnerResponse(partner);
        response.setTempPassword(rawPassword);
        return response;
    }

    /**
     * Liste tous les partenaires de l'entreprise de l'administrateur avec filtres optionnels.
     */
    @Transactional(readOnly = true)
    public List<PartnerResponse> getAllPartners(Utilisateur admin, String search, Boolean actif) {
        return getAllPartners(admin, search, actif, false);
    }

    public List<PartnerResponse> getAllPartners(Utilisateur admin, String search, Boolean actif, boolean assignable) {
        verifyEnterpriseAccess(admin);
        Long entrepriseId = admin.getEntreprise().getId();

        List<Utilisateur> partners = (isManager(admin) && !assignable)
                ? projetRepository.findDistinctPartenairesByManagerId(admin.getId())
                : utilisateurRepository.findByEntrepriseIdAndRoleOrderByCreatedAtDesc(entrepriseId, "PARTENAIRE");

        return partners.stream()
                .filter(p -> {
                    if (actif != null && !actif.equals(p.getActif())) {
                        return false;
                    }
                    if (search != null && !search.isBlank()) {
                        String s = search.trim().toLowerCase();
                        boolean matchNom = p.getNom() != null && p.getNom().toLowerCase().contains(s);
                        boolean matchPrenom = p.getPrenom() != null && p.getPrenom().toLowerCase().contains(s);
                        boolean matchEmail = p.getEmail() != null && p.getEmail().toLowerCase().contains(s);
                        boolean matchRaison = p.getRaisonSociale() != null && p.getRaisonSociale().toLowerCase().contains(s);
                        return matchNom || matchPrenom || matchEmail || matchRaison;
                    }
                    return true;
                })
                .map(this::toPartnerResponse)
                .collect(Collectors.toList());
    }

    /**
     * Récupère un partenaire par son identifiant (avec contrôle d'isolation multi-tenant).
     */
    @Transactional(readOnly = true)
    public PartnerResponse getPartnerById(Utilisateur admin, Long partnerId) {
        verifyEnterpriseAccess(admin);
        Utilisateur partner = findPartnerOrThrow(admin, partnerId);
        assertManagerCanSeePartner(admin, partnerId);
        return toPartnerResponse(partner);
    }

    /**
     * Met à jour les informations d'un partenaire.
     */
    @Transactional
    public PartnerResponse updatePartner(Utilisateur admin, Long partnerId, UpdatePartnerRequest request) {
        verifyAdminAccess(admin);
        Utilisateur partner = findPartnerOrThrow(admin, partnerId);

        String newEmail = (request.getEmail() != null && !request.getEmail().isBlank())
                ? request.getEmail().trim().toLowerCase()
                : partner.getEmail();

        final Long currentPartnerId = partner.getId();

        utilisateurRepository.findByEmail(newEmail).ifPresent(existing -> {
            if (!existing.getId().equals(currentPartnerId)) {
                throw new IllegalArgumentException("Cette adresse email est déjà utilisée par un autre compte.");
            }
        });

        partner.setEmail(newEmail);
        partner.setNom(request.getNom().trim());
        partner.setPrenom(request.getPrenom().trim());
        partner.setTelephone(request.getTelephone() != null ? request.getTelephone().trim() : null);
        partner.setRaisonSociale(request.getRaisonSociale().trim());

        Utilisateur saved = utilisateurRepository.save(partner);
        journalAuditService.logUserAction(admin, null, null, "PARTENAIRE_MODIFIE", "PARTENAIRE",
                saved.getId(), saved.getPrenom() + " " + saved.getNom() + " — " + saved.getEmail());
        return toPartnerResponse(saved);
    }

    /**
     * Active ou désactive un compte partenaire (PATCH /api/partners/{id}/status).
     */
    @Transactional
    public PartnerResponse updatePartnerStatus(Utilisateur admin, Long partnerId, boolean actif) {
        verifyAdminAccess(admin);
        Utilisateur partner = findPartnerOrThrow(admin, partnerId);

        partner.setActif(actif);
        partner = utilisateurRepository.save(partner);
        journalAuditService.logUserAction(admin, null, null, "PARTENAIRE_STATUT", "PARTENAIRE",
                partner.getId(), partner.getPrenom() + " " + partner.getNom()
                        + " → " + (actif ? "actif" : "inactif"));
        return toPartnerResponse(partner);
    }

    /**
     * Réinitialise le mot de passe d'un partenaire et lui renvoie un nouveau mot de passe temporaire.
     */
    @Transactional
    public PartnerResponse resetPassword(Utilisateur admin, Long partnerId) {
        verifyAdminAccess(admin);
        Utilisateur partner = findPartnerOrThrow(admin, partnerId);

        String newTempPassword = generateSecureTemporaryPassword();
        partner.setMotDePasseHash(passwordEncoder.encode(newTempPassword));
        partner.setMustChangePassword(true);
        partner.setMdpTempExpireAt(LocalDateTime.now().plusDays(7));
        partner = utilisateurRepository.save(partner);

        emailService.sendPartnerCredentials(
                partner.getEmail(),
                partner.getPrenom() + " " + partner.getNom(),
                newTempPassword,
                partner.getEntreprise().getNom()
        );

        PartnerResponse response = toPartnerResponse(partner);
        response.setTempPassword(newTempPassword);
        journalAuditService.logUserAction(admin, null, null, "PARTENAIRE_MDP_REINITIALISE", "PARTENAIRE",
                partner.getId(), partner.getPrenom() + " " + partner.getNom() + " — " + partner.getEmail());
        return response;
    }

    private Utilisateur findPartnerOrThrow(Utilisateur admin, Long partnerId) {
        Long entrepriseId = admin.getEntreprise().getId();
        return utilisateurRepository.findByIdAndEntrepriseIdAndRole(partnerId, entrepriseId, "PARTENAIRE")
                .orElseThrow(() -> new IllegalArgumentException("Partenaire introuvable ou non autorisé (ID : " + partnerId + ")."));
    }

    private void verifyEnterpriseAccess(Utilisateur user) {
        if (user == null) {
            throw new IllegalArgumentException("Authentification requise.");
        }
        if (user.getEntreprise() == null) {
            throw new IllegalStateException("L'utilisateur n'est rattaché à aucune entreprise.");
        }
        if (!"ENTREPRISE".equalsIgnoreCase(user.getRole())) {
            throw new SecurityException("Action réservée aux membres de l'entreprise.");
        }
    }

    private boolean isManager(Utilisateur user) {
        return user != null && "MANAGER".equalsIgnoreCase(user.getProfil());
    }

    private void assertManagerCanSeePartner(Utilisateur user, Long partnerId) {
        if (!isManager(user)) return;
        if (projetRepository.countPartenaireOnManagerProjects(user.getId(), partnerId) == 0) {
            throw new SecurityException("Accès refusé : ce partenaire n'est rattaché à aucun de vos projets.");
        }
    }

    private void verifyAdminAccess(Utilisateur user) {
        verifyEnterpriseAccess(user);
        boolean isAdmin = "ADMIN".equalsIgnoreCase(user.getProfil());
        if (!isAdmin) {
            throw new IllegalStateException("Action réservée aux administrateurs de l'entreprise.");
        }
    }

    private String generateSecureTemporaryPassword() {
        StringBuilder sb = new StringBuilder(10);
        // Garantir au moins une minuscule, une majuscule, un chiffre et un caractère spécial
        sb.append(CHAR_LOWER.charAt(RANDOM.nextInt(CHAR_LOWER.length())));
        sb.append(CHAR_UPPER.charAt(RANDOM.nextInt(CHAR_UPPER.length())));
        sb.append(NUMBER.charAt(RANDOM.nextInt(NUMBER.length())));
        sb.append(SPECIAL.charAt(RANDOM.nextInt(SPECIAL.length())));

        for (int i = 4; i < 10; i++) {
            sb.append(ALL_CHARS.charAt(RANDOM.nextInt(ALL_CHARS.length())));
        }

        // Mélanger les caractères
        char[] chars = sb.toString().toCharArray();
        for (int i = chars.length - 1; i > 0; i--) {
            int j = RANDOM.nextInt(i + 1);
            char temp = chars[i];
            chars[i] = chars[j];
            chars[j] = temp;
        }
        return new String(chars);
    }

    public PartnerResponse toPartnerResponse(Utilisateur u) {
        return PartnerResponse.builder()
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
                .derniereConnexion(u.getDerniereConnexion())
                .createdAt(u.getCreatedAt())
                .updatedAt(u.getUpdatedAt())
                .nbProjets((int) projetRepository.countByPartenaireId(u.getId()))
                .build();
    }
}
