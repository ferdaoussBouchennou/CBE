package com.spring.backend.service;

import com.spring.backend.dto.partner.CreatePartnerRequest;
import com.spring.backend.dto.partner.PartnerResponse;
import com.spring.backend.dto.partner.UpdatePartnerRequest;
import com.spring.backend.dto.project.ProjectAssociationDto;
import com.spring.backend.entity.Entreprise;
import com.spring.backend.entity.Utilisateur;
import com.spring.backend.entity.Volet;
import com.spring.backend.repository.ProjetRepository;
import com.spring.backend.repository.UtilisateurRepository;
import com.spring.backend.repository.VoletRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
public class PartnerService {

    private final UtilisateurRepository utilisateurRepository;
    private final ProjetRepository projetRepository;
    private final VoletRepository voletRepository;
    private final AccountInvitationService accountInvitationService;
    private final JournalAuditService journalAuditService;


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

        Utilisateur partner = Utilisateur.builder()
                .entreprise(entreprise)
                .email(email)
                .motDePasseHash(null)
                .nom(request.getNom().trim())
                .prenom(request.getPrenom().trim())
                .telephone(request.getTelephone() != null ? request.getTelephone().trim() : null)
                .raisonSociale(request.getRaisonSociale().trim())
                .role("PARTENAIRE")
                .profil(null) // Doit être null pour PARTENAIRE (contrainte ck_utilisateur_profil)
                .actif(false)
                .mustChangePassword(true)
                .mdpTempExpireAt(null)
                .createdBy(admin.getId())
                .build();

        partner = utilisateurRepository.save(partner);

        boolean invitationSent = accountInvitationService.sendInvitation(admin, partner, "Partenaire");

        journalAuditService.logUserAction(admin, null, null, "PARTENAIRE_CREE", "PARTENAIRE",
                partner.getId(), partner.getPrenom() + " " + partner.getNom() + " — " + partner.getEmail());

        PartnerResponse response = toPartnerResponse(partner);
        response.setInvitationEnvoyee(invitationSent);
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
                .map(p -> toPartnerResponse(p, isManager(admin) && !assignable ? admin.getId() : null))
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
        return toPartnerResponse(partner, isManager(admin) ? admin.getId() : null);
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

        if (actif && Boolean.TRUE.equals(partner.getMustChangePassword())) {
            throw new IllegalStateException("Une invitation en attente ne peut pas être activée avant le choix du mot de passe.");
        }
        partner.setActif(actif);
        partner.setSessionVersion((partner.getSessionVersion() == null ? 0 : partner.getSessionVersion()) + 1);
        partner = utilisateurRepository.save(partner);
        journalAuditService.logUserAction(admin, null, null, "PARTENAIRE_STATUT", "PARTENAIRE",
                partner.getId(), partner.getPrenom() + " " + partner.getNom()
                        + " → " + (actif ? "actif" : "inactif"));
        return toPartnerResponse(partner);
    }

    /**
     * Envoie un lien d'invitation ou de réinitialisation à un partenaire.
     */
    @Transactional
    public PartnerResponse resetPassword(Utilisateur admin, Long partnerId) {
        verifyAdminAccess(admin);
        Utilisateur partner = findPartnerOrThrow(admin, partnerId);

        boolean sent = Boolean.TRUE.equals(partner.getMustChangePassword()) && !Boolean.TRUE.equals(partner.getActif())
                ? accountInvitationService.resendInvitation(admin, partner, "Partenaire")
                : accountInvitationService.sendPasswordReset(admin, partner, "Partenaire");
        PartnerResponse response = toPartnerResponse(partner);
        response.setInvitationEnvoyee(sent);
        return response;
    }

    @Transactional
    public PartnerResponse resendInvitation(Utilisateur admin, Long partnerId) {
        verifyAdminAccess(admin);
        Utilisateur partner = findPartnerOrThrow(admin, partnerId);
        boolean sent = accountInvitationService.resendInvitation(admin, partner, "Partenaire");
        PartnerResponse response = toPartnerResponse(partner);
        response.setInvitationEnvoyee(sent);
        return response;
    }

    @Transactional
    public void cancelInvitation(Utilisateur admin, Long partnerId) {
        verifyAdminAccess(admin);
        accountInvitationService.cancelInvitation(admin, findPartnerOrThrow(admin, partnerId));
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

    public PartnerResponse toPartnerResponse(Utilisateur u) {
        return toPartnerResponse(u, null);
    }

    private PartnerResponse toPartnerResponse(Utilisateur u, Long managerId) {
        List<Volet> partnerVolets = voletRepository.findByPartenaireId(u.getId()).stream()
                .filter(v -> v.getProjet() != null && v.getProjet().getEntreprise() != null && u.getEntreprise() != null
                        && v.getProjet().getEntreprise().getId().equals(u.getEntreprise().getId()))
                .filter(v -> managerId == null || v.getProjet().hasManager(managerId))
                .toList();
        List<ProjectAssociationDto> projets = partnerVolets.stream()
                .map(v -> ProjectAssociationDto.builder()
                        .projetId(v.getProjet().getId()).code(v.getProjet().getCode()).nom(v.getProjet().getNom())
                        .voletId(v.getId()).voletStatut(v.getStatut()).build())
                .toList();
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
                .statut(Boolean.TRUE.equals(u.getMustChangePassword()) && !Boolean.TRUE.equals(u.getActif()) ? "Invité" : Boolean.TRUE.equals(u.getActif()) ? "Actif" : "Désactivé")
                .entrepriseId(u.getEntreprise() != null ? u.getEntreprise().getId() : null)
                .createdBy(u.getCreatedBy())
                .mdpTempExpireAt(null)
                .derniereConnexion(u.getDerniereConnexion())
                .createdAt(u.getCreatedAt())
                .updatedAt(u.getUpdatedAt())
                .nbProjets((int) partnerVolets.stream().filter(v -> "ACTIF".equalsIgnoreCase(v.getStatut()))
                        .map(v -> v.getProjet().getId()).distinct().count())
                .projets(projets)
                .build();
    }
}
