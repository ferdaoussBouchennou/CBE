package com.spring.backend.service;

import com.spring.backend.dto.AuthResponse;
import com.spring.backend.dto.ChangePasswordRequest;
import com.spring.backend.dto.LoginRequest;
import com.spring.backend.dto.RegisterRequest;
import com.spring.backend.dto.UpdateProfileRequest;
import com.spring.backend.dto.UserDto;
import com.spring.backend.dto.auth.SetPasswordRequest;
import com.spring.backend.entity.Entreprise;
import com.spring.backend.entity.Utilisateur;
import com.spring.backend.repository.EntrepriseRepository;
import com.spring.backend.repository.UtilisateurRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class AuthService {

    private static final Set<String> NOTIFICATION_KEYS = Set.of("ETAPE", "MESSAGE", "REUNION", "TACHE", "DEMANDE");

    private final EntrepriseRepository entrepriseRepository;
    private final UtilisateurRepository utilisateurRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final JournalAuditService journalAuditService;
    private final AccountInvitationService accountInvitationService;

    @Transactional
    public AuthResponse register(RegisterRequest request) {
        String email = request.getEmail().trim().toLowerCase();
        if (utilisateurRepository.existsByEmail(email)) {
            throw new IllegalArgumentException("Cet email est déjà utilisé par un autre compte.");
        }

        // 1. Déterminer le code pays ISO (max 2 caractères)
        String pays = "MA";
        if (request.getPays() != null && !request.getPays().isBlank()) {
            String p = request.getPays().trim().toUpperCase();
            if (p.contains("MAROC") || p.equals("MA")) {
                pays = "MA";
            } else if (p.contains("FRANCE") || p.equals("FR")) {
                pays = "FR";
            } else if (p.contains("BELGIQUE") || p.equals("BE")) {
                pays = "BE";
            } else if (p.length() <= 2) {
                pays = p;
            }
        }

        // 2. Normaliser la taille
        String taille = request.getTaille() != null && !request.getTaille().isBlank()
                ? request.getTaille().replace(" employés", "").replace(" ", "")
                : "1-10";

        // 3. Créer l'entreprise
        Entreprise entreprise = Entreprise.builder()
                .nom(request.getNomEntreprise().trim())
                .secteur(request.getSecteur() != null ? request.getSecteur().trim() : null)
                .taille(taille)
                .pays(pays)
                .adresse(request.getAdresse())
                .build();
        entreprise = entrepriseRepository.save(entreprise);

        // 4. Créer l'administrateur principal de l'entreprise
        Utilisateur admin = Utilisateur.builder()
                .entreprise(entreprise)
                .email(email)
                .motDePasseHash(passwordEncoder.encode(request.getMotDePasse()))
                .nom(request.getNom().trim())
                .prenom(request.getPrenom().trim())
                .telephone(request.getTelephone())
                .role("ENTREPRISE")
                .profil("ADMIN")
                .actif(true)
                .mustChangePassword(false)
                .derniereConnexion(LocalDateTime.now())
                .build();
        admin = utilisateurRepository.save(admin);
        journalAuditService.logUserAction(admin, null, null, "INSCRIPTION", "ENTREPRISE",
                entreprise.getId(), entreprise.getNom());

        // 5. Générer le JWT
        String token = jwtService.generateToken(admin);

        return AuthResponse.builder()
                .token(token)
                .user(toUserDto(admin))
                .message("Compte entreprise et administrateur créés avec succès")
                .build();
    }

    @Transactional
    public AuthResponse login(LoginRequest request) {
        String email = request.getEmail().trim().toLowerCase();
        Utilisateur user = utilisateurRepository.findByEmail(email)
                .orElseThrow(() -> new IllegalArgumentException("Identifiants invalides (email ou mot de passe incorrect)."));

        if (!Boolean.TRUE.equals(user.getActif()) && Boolean.TRUE.equals(user.getMustChangePassword())) {
            throw new IllegalStateException("Votre compte est invité. Ouvrez le lien reçu par email ou demandez un nouvel envoi.");
        }

        if (!Boolean.TRUE.equals(user.getActif())) {
            throw new IllegalStateException("Ce compte est désactivé. Veuillez contacter l'entreprise.");
        }

        if (user.getMotDePasseHash() == null || !passwordEncoder.matches(request.getMotDePasse(), user.getMotDePasseHash())) {
            throw new IllegalArgumentException("Identifiants invalides (email ou mot de passe incorrect).");
        }

        user.setDerniereConnexion(LocalDateTime.now());
        utilisateurRepository.save(user);
        journalAuditService.logUserAction(user, null, null, "CONNEXION", "UTILISATEUR", user.getId(), user.getEmail());

        String token = jwtService.generateToken(user);

        return AuthResponse.builder()
                .token(token)
                .user(toUserDto(user))
                .message("Connexion réussie")
                .build();
    }

    public UserDto getCurrentUser(String token) {
        return toUserDto(loadUserFromToken(token));
    }

    @Transactional
    public UserDto updateProfile(String token, UpdateProfileRequest request) {
        Utilisateur user = loadUserFromToken(token);
        boolean changed = false;
        if (request.getPrenom() != null) {
            String value = request.getPrenom().trim();
            validateProfileName(value, "Prénom");
            user.setPrenom(value);
            changed = true;
        }
        if (request.getNom() != null) {
            String value = request.getNom().trim();
            validateProfileName(value, "Nom");
            user.setNom(value);
            changed = true;
        }
        if (request.getTelephone() != null) {
            String value = request.getTelephone().trim();
            if (!value.isEmpty() && !value.matches("\\+[1-9][0-9]{7,14}")) {
                throw new IllegalArgumentException("Le téléphone doit être au format international, par exemple +33123456789.");
            }
            user.setTelephone(value.isEmpty() ? null : value);
            changed = true;
        }
        if (request.getPreferencesNotifications() != null) {
            applyNotificationPreferences(user, request.getPreferencesNotifications());
            changed = true;
        }
        if (request.getAdresseEntreprise() != null && user.getEntreprise() != null) {
            user.getEntreprise().setAdresse(request.getAdresseEntreprise().trim());
            entrepriseRepository.save(user.getEntreprise());
            changed = true;
        }
        if (!changed) return toUserDto(user);
        Utilisateur saved = utilisateurRepository.save(user);
        journalAuditService.logUserAction(saved, null, null, "MODIFICATION_PROFIL", "UTILISATEUR",
                saved.getId(), "Profil ou préférences de notification mis à jour.");
        return toUserDto(saved);
    }

    @Transactional
    public void changePassword(String token, ChangePasswordRequest request) {
        changePasswordAndRefreshToken(token, request);
    }

    @Transactional
    public String changePasswordAndRefreshToken(String token, ChangePasswordRequest request) {
        Utilisateur user = loadUserFromToken(token);
        if (!passwordEncoder.matches(request.getMotDePasseActuel(), user.getMotDePasseHash())) {
            throw new IllegalArgumentException("Mot de passe actuel incorrect.");
        }
        String nouveau = request.getNouveauMotDePasse() != null ? request.getNouveauMotDePasse() : "";
        validatePassword(nouveau);
        if (!nouveau.matches("^(?=.*[a-z])(?=.*[A-Z])(?=.*\\d).+$")) {
            throw new IllegalArgumentException("Le mot de passe doit contenir une majuscule, une minuscule et un chiffre.");
        }
        if (user.getMotDePasseHash() != null && passwordEncoder.matches(nouveau, user.getMotDePasseHash())) {
            throw new IllegalArgumentException("Le nouveau mot de passe doit être différent de l'ancien.");
        }
        user.setMotDePasseHash(passwordEncoder.encode(nouveau));
        user.setPasswordChangedAt(LocalDateTime.now());
        user.setMustChangePassword(false);
        user.setMdpTempExpireAt(null);
        user.setSessionVersion((user.getSessionVersion() == null ? 0 : user.getSessionVersion()) + 1);
        Utilisateur saved = utilisateurRepository.save(user);
        journalAuditService.logUserAction(saved, null, null, "CHANGEMENT_MOT_DE_PASSE", "UTILISATEUR",
                saved.getId(), "Mot de passe modifié.");
        return jwtService.generateToken(saved);
    }

    @Transactional
    public AuthResponse completePassword(SetPasswordRequest request) {
        Utilisateur user = accountInvitationService.completePassword(request.getToken(), request.getNouveauMotDePasse(), request.getConfirmationMotDePasse());
        return AuthResponse.builder().token(jwtService.generateToken(user)).user(toUserDto(user))
                .message("Mot de passe défini avec succès.").build();
    }

    public AccountInvitationService.InvitationInfo getInvitationInfo(String token) {
        return accountInvitationService.getInvitationInfo(token);
    }

    @Transactional
    public void requestPasswordReset(String email) {
        accountInvitationService.requestPasswordReset(email);
    }

    private void validatePassword(String password) {
        if (password.length() < 8) throw new IllegalArgumentException("Le mot de passe doit contenir au moins 8 caractères.");
        if (!password.matches("^(?=.*[a-z])(?=.*[A-Z])(?=.*\\d).+$")) {
            throw new IllegalArgumentException("Le mot de passe doit contenir une majuscule, une minuscule et un chiffre.");
        }
    }

    private void validateProfileName(String value, String label) {
        if (value.length() < 2 || value.length() > 50) {
            throw new IllegalArgumentException(label + " doit contenir entre 2 et 50 caractères.");
        }
    }

    private void applyNotificationPreferences(Utilisateur user, Map<String, Boolean> preferences) {
        for (Map.Entry<String, Boolean> preference : preferences.entrySet()) {
            String key = preference.getKey() == null ? "" : preference.getKey().trim().toUpperCase();
            Boolean enabled = preference.getValue();
            if (!NOTIFICATION_KEYS.contains(key) || enabled == null) {
                throw new IllegalArgumentException("Préférence de notification invalide.");
            }
            switch (key) {
                case "ETAPE" -> user.setNotificationEtape(enabled);
                case "MESSAGE" -> user.setNotificationMessage(enabled);
                case "REUNION" -> user.setNotificationReunion(enabled);
                case "TACHE" -> user.setNotificationTache(enabled);
                case "DEMANDE" -> user.setNotificationDemande(enabled);
                default -> throw new IllegalArgumentException("Préférence de notification invalide.");
            }
        }
    }

    private Map<String, Boolean> notificationPreferences(Utilisateur user) {
        Map<String, Boolean> preferences = new LinkedHashMap<>();
        preferences.put("ETAPE", user.getNotificationEtape() == null || user.getNotificationEtape());
        preferences.put("MESSAGE", user.getNotificationMessage() == null || user.getNotificationMessage());
        preferences.put("REUNION", user.getNotificationReunion() == null || user.getNotificationReunion());
        preferences.put("TACHE", user.getNotificationTache() == null || user.getNotificationTache());
        preferences.put("DEMANDE", user.getNotificationDemande() == null || user.getNotificationDemande());
        return preferences;
    }

    private Utilisateur loadUserFromToken(String token) {
        if (token != null && token.startsWith("Bearer ")) {
            token = token.substring(7);
        }
        if (!jwtService.validateToken(token)) {
            throw new IllegalArgumentException("Token invalide ou expiré.");
        }
        String email = jwtService.extractEmail(token);
        Utilisateur user = utilisateurRepository.findByEmail(email)
                .orElseThrow(() -> new IllegalArgumentException("Utilisateur non trouvé."));
        long currentVersion = user.getSessionVersion() == null ? 0 : user.getSessionVersion();
        if (!Boolean.TRUE.equals(user.getActif()) || jwtService.extractSessionVersion(token) != currentVersion) {
            throw new IllegalArgumentException("Session expirée. Veuillez vous reconnecter.");
        }
        return user;
    }

    private UserDto toUserDto(Utilisateur u) {
        return UserDto.builder()
                .id(u.getId())
                .email(u.getEmail())
                .nom(u.getNom())
                .prenom(u.getPrenom())
                .role(u.getRole())
                .profil(u.getProfil())
                .telephone(u.getTelephone())
                .raisonSociale(u.getRaisonSociale())
                .entrepriseId(u.getEntreprise() != null ? u.getEntreprise().getId() : null)
                .nomEntreprise(u.getEntreprise() != null ? u.getEntreprise().getNom() : null)
                .adresseEntreprise(u.getEntreprise() != null ? u.getEntreprise().getAdresse() : null)
                .derniereConnexion(u.getDerniereConnexion())
                .passwordChangedAt(u.getPasswordChangedAt())
                .preferencesNotifications(notificationPreferences(u))
                .build();
    }
}
