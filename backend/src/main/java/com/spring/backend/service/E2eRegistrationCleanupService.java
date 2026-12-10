package com.spring.backend.service;

import com.spring.backend.entity.Utilisateur;
import com.spring.backend.repository.EntrepriseRepository;
import com.spring.backend.repository.UtilisateurRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Locale;
import java.util.regex.Pattern;

@Service
@Profile("e2e")
@RequiredArgsConstructor
public class E2eRegistrationCleanupService {

    private static final Pattern GENERATED_E2E_EMAIL = Pattern.compile("^test-[0-9]+@cbe-e2e\\.test$");

    private final UtilisateurRepository utilisateurRepository;
    private final EntrepriseRepository entrepriseRepository;
    private final JdbcTemplate jdbcTemplate;

    @Transactional
    public void deleteRegistration(String email) {
        String normalizedEmail = email == null ? "" : email.trim().toLowerCase(Locale.ROOT);
        if (!GENERATED_E2E_EMAIL.matcher(normalizedEmail).matches()) {
            throw new IllegalArgumentException("Seuls les emails générés du domaine E2E peuvent être nettoyés.");
        }

        Utilisateur user = utilisateurRepository.findByEmail(normalizedEmail).orElse(null);
        if (user == null) {
            return;
        }

        if (!"ENTREPRISE".equalsIgnoreCase(user.getRole()) || !"ADMIN".equalsIgnoreCase(user.getProfil())) {
            throw new IllegalStateException("Le compte ciblé n'est pas un administrateur créé par l'inscription E2E.");
        }

        Long companyId = user.getEntreprise().getId();
        if (utilisateurRepository.countByEntrepriseId(companyId) != 1) {
            throw new IllegalStateException("L'entreprise contient d'autres comptes; le nettoyage est annulé.");
        }

        // L'inscription et la connexion de vérification créent des événements d'audit.
        jdbcTemplate.update(
                "DELETE FROM journal_audit WHERE entreprise_id = ? OR utilisateur_id = ?",
                companyId,
                user.getId());
        utilisateurRepository.delete(user);
        utilisateurRepository.flush();
        entrepriseRepository.deleteById(companyId);
    }
}
