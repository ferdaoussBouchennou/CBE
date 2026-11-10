package com.spring.backend.service;

import com.spring.backend.entity.Utilisateur;
import com.spring.backend.repository.UtilisateurRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.Base64;
import java.util.HexFormat;

@Service
@RequiredArgsConstructor
@Slf4j
public class AccountInvitationService {
    private static final SecureRandom RANDOM = new SecureRandom();

    private final UtilisateurRepository utilisateurRepository;
    private final PasswordEncoder passwordEncoder;
    private final EmailService emailService;
    private final JournalAuditService journalAuditService;

    @Value("${app.frontend-url:http://localhost:5173}")
    private String frontendUrl;
    @Value("${app.accounts.invitation-expiration-hours:72}")
    private long invitationExpirationHours;
    @Value("${app.accounts.reset-expiration-hours:24}")
    private long resetExpirationHours;

    @Transactional
    public boolean sendInvitation(Utilisateur actor, Utilisateur target, String roleLabel) {
        String rawToken = newToken();
        target.setMotDePasseHash(null);
        target.setActif(false);
        target.setMustChangePassword(true);
        target.setMdpTempExpireAt(null);
        target.setResetTokenHash(hash(rawToken));
        target.setResetTokenType("INVITATION");
        target.setResetTokenExpiresAt(LocalDateTime.now(ZoneOffset.UTC).plusHours(invitationExpirationHours));
        utilisateurRepository.save(target);
        boolean sent = deliver(target, actor, roleLabel, rawToken, invitationExpirationHours, true);
        if (sent) audit(target, actor, "INVITATION_ENVOYEE", "Invitation envoyée pour le compte " + target.getEmail());
        return sent;
    }

    @Transactional
    public boolean resendInvitation(Utilisateur admin, Utilisateur target, String roleLabel) {
        if (!isPendingInvitation(target)) {
            throw new IllegalStateException("Ce compte n'est pas en attente d'acceptation.");
        }
        return sendInvitation(admin, target, roleLabel);
    }

    @Transactional
    public boolean sendPasswordReset(Utilisateur admin, Utilisateur target, String roleLabel) {
        if (!Boolean.TRUE.equals(target.getActif())) {
            throw new IllegalStateException("Un compte désactivé ne peut pas recevoir de lien de réinitialisation.");
        }
        String rawToken = newToken();
        target.setResetTokenHash(hash(rawToken));
        target.setResetTokenType("PASSWORD_RESET");
        target.setResetTokenExpiresAt(LocalDateTime.now(ZoneOffset.UTC).plusHours(resetExpirationHours));
        utilisateurRepository.save(target);
        boolean sent = deliver(target, admin, roleLabel, rawToken, resetExpirationHours, false);
        audit(target, admin, "MOT_DE_PASSE_REINITIALISATION_DEMANDEE",
                sent ? "Lien de réinitialisation envoyé" : "Lien de réinitialisation créé, envoi email échoué");
        return sent;
    }

    @Transactional
    public void cancelInvitation(Utilisateur admin, Utilisateur target) {
        if (!isPendingInvitation(target)) {
            throw new IllegalStateException("Seule une invitation non acceptée peut être annulée.");
        }
        clearToken(target);
        target.setActif(false);
        target.setMustChangePassword(false);
        target.setSessionVersion(version(target) + 1);
        utilisateurRepository.save(target);
        audit(target, admin, "INVITATION_ANNULEE", "Invitation annulée pour le compte " + target.getEmail());
    }

    @Transactional
    public void requestPasswordReset(String email) {
        utilisateurRepository.findByEmail(email.trim().toLowerCase()).ifPresent(target -> {
            if (!Boolean.TRUE.equals(target.getActif())) {
                if (isPendingInvitation(target)) {
                    Utilisateur actor = target.getCreatedBy() == null ? null
                            : utilisateurRepository.findById(target.getCreatedBy()).orElse(null);
                    sendInvitation(actor != null ? actor : target, target, roleLabel(target));
                }
                return;
            }
            String rawToken = newToken();
            target.setResetTokenHash(hash(rawToken));
            target.setResetTokenType("PASSWORD_RESET");
            target.setResetTokenExpiresAt(LocalDateTime.now(ZoneOffset.UTC).plusHours(resetExpirationHours));
            utilisateurRepository.save(target);
            boolean sent = deliver(target, null, roleLabel(target), rawToken, resetExpirationHours, false);
            audit(target, target, "MOT_DE_PASSE_REINITIALISATION_DEMANDEE",
                    sent ? "Lien de réinitialisation demandé" : "Lien de réinitialisation demandé; envoi email échoué");
        });
    }

    @Transactional(readOnly = true)
    public InvitationInfo getInvitationInfo(String rawToken) {
        Utilisateur target = findValidToken(rawToken);
        if (target == null) return InvitationInfo.invalid();
        return new InvitationInfo(true, target.getEmail(), target.getEntreprise() != null ? target.getEntreprise().getNom() : null,
                roleLabel(target), target.getResetTokenType());
    }

    @Transactional
    public Utilisateur completePassword(String rawToken, String password, String confirmation) {
        if (password == null || password.length() < 8 || !password.matches("^(?=.*[a-z])(?=.*[A-Z])(?=.*\\d).+$")) {
            throw new IllegalArgumentException("Le mot de passe doit contenir au moins 8 caractères, une majuscule, une minuscule et un chiffre.");
        }
        if (!password.equals(confirmation)) throw new IllegalArgumentException("La confirmation du mot de passe ne correspond pas.");
        Utilisateur target = findValidToken(rawToken);
        if (target == null) throw new IllegalArgumentException("Ce lien est invalide, expiré ou déjà utilisé. Contactez l'entreprise pour demander un nouveau lien.");

        String tokenType = target.getResetTokenType();
        if ("INVITATION".equals(tokenType)) {
            if (Boolean.TRUE.equals(target.getActif())) throw new IllegalArgumentException("Ce lien est invalide ou a déjà été utilisé.");
            target.setActif(true);
            target.setMustChangePassword(false);
            audit(target, target, "INVITATION_ACCEPTEE", "Invitation acceptée pour le compte " + target.getEmail());
        } else if ("PASSWORD_RESET".equals(tokenType)) {
            if (!Boolean.TRUE.equals(target.getActif())) throw new IllegalArgumentException("Ce lien est invalide ou le compte n'est plus actif.");
            audit(target, target, "MOT_DE_PASSE_REINITIALISE", "Mot de passe réinitialisé pour le compte " + target.getEmail());
        } else {
            throw new IllegalArgumentException("Ce lien est invalide, expiré ou déjà utilisé.");
        }

        target.setMotDePasseHash(passwordEncoder.encode(password));
        target.setPasswordChangedAt(LocalDateTime.now(ZoneOffset.UTC));
        target.setMustChangePassword(false);
        target.setMdpTempExpireAt(null);
        target.setDerniereConnexion(LocalDateTime.now(ZoneOffset.UTC));
        target.setSessionVersion(version(target) + 1);
        clearToken(target);
        return utilisateurRepository.save(target);
    }

    private Utilisateur findValidToken(String rawToken) {
        if (rawToken == null || rawToken.isBlank()) return null;
        Utilisateur target = utilisateurRepository.findByResetTokenHash(hash(rawToken)).orElse(null);
        if (target == null || target.getResetTokenExpiresAt() == null
                || !target.getResetTokenExpiresAt().isAfter(LocalDateTime.now(ZoneOffset.UTC))) return null;
        if (!"INVITATION".equals(target.getResetTokenType()) && !"PASSWORD_RESET".equals(target.getResetTokenType())) return null;
        if ("INVITATION".equals(target.getResetTokenType()) && Boolean.TRUE.equals(target.getActif())) return null;
        if ("PASSWORD_RESET".equals(target.getResetTokenType()) && !Boolean.TRUE.equals(target.getActif())) return null;
        return target;
    }

    private boolean deliver(Utilisateur target, Utilisateur actor, String role, String token, long expiryHours, boolean invitation) {
        String url = frontendUrl.replaceAll("/$", "") + "/set-password?token=" + token;
        String company = target.getEntreprise() != null ? target.getEntreprise().getNom() : "CBE";
        String actorName = actor == null ? company : ((actor.getPrenom() == null ? "" : actor.getPrenom()) + " " + (actor.getNom() == null ? "" : actor.getNom())).trim();
        try {
            emailService.sendAccountActionLink(target.getEmail(), target.getPrenom() + " " + target.getNom(),
                    company, actorName, role, url, expiryHours, invitation);
            return true;
        } catch (RuntimeException ex) {
            log.warn("Envoi du lien de compte impossible pour l'utilisateur {}: {}", target.getId(), ex.getMessage());
            return false;
        }
    }

    private boolean isPendingInvitation(Utilisateur target) {
        return target != null && Boolean.TRUE.equals(target.getMustChangePassword())
                && !Boolean.TRUE.equals(target.getActif());
    }

    private void clearToken(Utilisateur target) {
        target.setResetTokenHash(null);
        target.setResetTokenType(null);
        target.setResetTokenExpiresAt(null);
    }

    private long version(Utilisateur target) { return target.getSessionVersion() == null ? 0 : target.getSessionVersion(); }

    private String roleLabel(Utilisateur target) {
        if ("CLIENT".equalsIgnoreCase(target.getRole())) return "Client";
        if ("PARTENAIRE".equalsIgnoreCase(target.getRole())) return "Partenaire";
        return "Manager";
    }

    private String newToken() {
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    private String hash(String rawToken) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(rawToken.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception ex) { throw new IllegalStateException("Impossible de sécuriser le lien.", ex); }
    }

    private void audit(Utilisateur target, Utilisateur actor, String action, String details) {
        Long entrepriseId = target.getEntreprise() != null ? target.getEntreprise().getId() : null;
        journalAuditService.logAction(entrepriseId, actor != null ? actor.getId() : null, null, null,
                action, "UTILISATEUR", target.getId(), details, null);
    }

    public record InvitationInfo(boolean valid, String email, String companyName, String role, String type) {
        static InvitationInfo invalid() { return new InvitationInfo(false, null, null, null, null); }
    }
}
