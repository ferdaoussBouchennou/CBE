package com.spring.backend.config;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * Assouplit les ENUM MySQL hérités pour le modèle "projet conteneur / sujets d'échange".
 */
@Component
@RequiredArgsConstructor
@Slf4j
public class CollaborationSchemaMigrator implements ApplicationRunner {

    private final JdbcTemplate jdbcTemplate;

    @Override
    public void run(ApplicationArguments args) {
        runQuiet("ALTER TABLE projet MODIFY COLUMN manager_id BIGINT UNSIGNED NULL");
        runQuiet("CREATE TABLE IF NOT EXISTS projet_manager (projet_id BIGINT UNSIGNED NOT NULL, manager_id BIGINT UNSIGNED NOT NULL, PRIMARY KEY (projet_id, manager_id), CONSTRAINT fk_projet_manager_projet FOREIGN KEY (projet_id) REFERENCES projet (id), CONSTRAINT fk_projet_manager_utilisateur FOREIGN KEY (manager_id) REFERENCES utilisateur (id)) ENGINE=InnoDB");
        runQuiet("INSERT IGNORE INTO projet_manager (projet_id, manager_id) SELECT p.id, p.manager_id FROM projet p JOIN utilisateur u ON u.id = p.manager_id AND u.entreprise_id = p.entreprise_id AND UPPER(u.profil) = 'MANAGER' WHERE p.manager_id IS NOT NULL");
        runQuiet("ALTER TABLE volet ADD COLUMN partenaire_actif_id BIGINT UNSIGNED NULL");
        runQuiet("UPDATE volet SET partenaire_actif_id = partenaire_id WHERE type = 'PARTENAIRE' AND statut = 'ACTIF' AND partenaire_id IS NOT NULL AND partenaire_actif_id IS NULL");
        runQuiet("UPDATE volet v JOIN (SELECT projet_id, partenaire_id, MIN(id) AS keep_id FROM volet WHERE type = 'PARTENAIRE' AND statut = 'ACTIF' AND partenaire_id IS NOT NULL GROUP BY projet_id, partenaire_id HAVING COUNT(*) > 1) d ON v.projet_id = d.projet_id AND v.partenaire_id = d.partenaire_id SET v.statut = 'FERME', v.closed_at = COALESCE(v.closed_at, CURRENT_TIMESTAMP), v.partenaire_actif_id = NULL WHERE v.id <> d.keep_id");
        runQuiet("ALTER TABLE volet ADD UNIQUE KEY uq_volet_partenaire_actif (projet_id, partenaire_actif_id)");
        runQuiet("UPDATE message m JOIN tache t ON t.id = m.tache_id SET m.volet_id = t.volet_id WHERE m.volet_id IS NULL AND m.projet_id = t.projet_id");
        runQuiet("UPDATE message m JOIN (SELECT projet_id, MIN(id) volet_id FROM volet WHERE type = 'CLIENT' AND statut = 'ACTIF' GROUP BY projet_id) v ON v.projet_id = m.projet_id SET m.volet_id = v.volet_id WHERE m.volet_id IS NULL AND m.projet_id IS NOT NULL");
        runQuiet("ALTER TABLE projet MODIFY COLUMN statut VARCHAR(50) NOT NULL DEFAULT 'ACTIF'");
        runQuiet("ALTER TABLE workflow_etape MODIFY COLUMN statut VARCHAR(50) NOT NULL DEFAULT 'EN_COURS'");
        runQuiet("ALTER TABLE echange_evenement ADD INDEX idx_echange_sujet (sujet_id, created_at)");

        runQuiet("ALTER TABLE workflow_etape ADD COLUMN valide_par_entreprise BOOLEAN DEFAULT FALSE");
        runQuiet("ALTER TABLE workflow_etape ADD COLUMN entreprise_validateur_nom VARCHAR(255) NULL");

        // Invitations de compte: aucun mot de passe n'est créé avant l'acceptation.
        runQuiet("ALTER TABLE utilisateur MODIFY COLUMN mot_de_passe_hash VARCHAR(255) NULL");
        runQuiet("ALTER TABLE utilisateur ADD COLUMN reset_token_type VARCHAR(20) NULL");
        runQuiet("ALTER TABLE utilisateur ADD COLUMN session_version BIGINT NOT NULL DEFAULT 0");
        runQuiet("UPDATE utilisateur SET actif = FALSE, mot_de_passe_hash = NULL, mdp_temp_expire_at = NULL, reset_token_hash = NULL, reset_token_expires_at = NULL, reset_token_type = 'INVITATION' WHERE actif = TRUE AND must_change_password = TRUE");
        runQuiet("ALTER TABLE workflow_etape ADD COLUMN entreprise_valide_at DATETIME NULL");
        runQuiet("ALTER TABLE workflow_etape ADD COLUMN valide_par_tiers BOOLEAN DEFAULT FALSE");
        runQuiet("ALTER TABLE workflow_etape ADD COLUMN tiers_validateur_nom VARCHAR(255) NULL");
        runQuiet("ALTER TABLE workflow_etape ADD COLUMN tiers_valide_at DATETIME NULL");

        runQuiet("UPDATE projet SET statut = 'ACTIF' WHERE UPPER(statut) IN ('EN_COURS','PLANIFIE','PLANIFIÉ','PLANIFIEE','A_VALIDER','EN_ATTENTE')");
        runQuiet("UPDATE projet SET statut = 'EN_PAUSE' WHERE UPPER(statut) IN ('EN PAUSE','EN-PAUSE')");
        runQuiet("UPDATE projet SET statut = 'ARCHIVE' WHERE UPPER(statut) IN ('CLOTURE','TERMINE','TERMINÉ','ARCHIVE')");
        runQuiet("UPDATE workflow_etape SET statut = 'EN_COURS' WHERE statut = 'A_VENIR'");
        runQuiet("UPDATE workflow_etape SET statut = 'EN_REVISION' WHERE statut = 'REJETEE'");

        // Espace client : marquage « lu » des notifications et dernière lecture du fil de messages.
        runQuiet("CREATE TABLE IF NOT EXISTS lu_marquage ("
                + "id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT, "
                + "utilisateur_id BIGINT UNSIGNED NOT NULL, "
                + "type VARCHAR(50) NOT NULL, "
                + "ref VARCHAR(100) NOT NULL, "
                + "lu_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, "
                + "PRIMARY KEY (id), "
                + "UNIQUE KEY uq_lu_marquage (utilisateur_id, type, ref), "
                + "CONSTRAINT fk_lu_marquage_utilisateur FOREIGN KEY (utilisateur_id) REFERENCES utilisateur (id)"
                + ") ENGINE=InnoDB");
        runQuiet("CREATE TABLE IF NOT EXISTS message_lecture ("
                + "id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT, "
                + "utilisateur_id BIGINT UNSIGNED NOT NULL, "
                + "projet_id BIGINT UNSIGNED NOT NULL, "
                + "derniere_lecture_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, "
                + "PRIMARY KEY (id), "
                + "UNIQUE KEY uq_message_lecture (utilisateur_id, projet_id), "
                + "CONSTRAINT fk_message_lecture_utilisateur FOREIGN KEY (utilisateur_id) REFERENCES utilisateur (id), "
                + "CONSTRAINT fk_message_lecture_projet FOREIGN KEY (projet_id) REFERENCES projet (id)"
                + ") ENGINE=InnoDB");

        // Espace client : typage des demandes (nouveau projet / évolution) et rattachement projet.
        runQuiet("ALTER TABLE demande_projet ADD COLUMN type VARCHAR(30) NULL DEFAULT 'NOUVEAU_PROJET'");
        runQuiet("ALTER TABLE demande_projet ADD COLUMN projet_id BIGINT UNSIGNED NULL");
        runQuiet("ALTER TABLE demande_projet ADD COLUMN projet_cree_id BIGINT UNSIGNED NULL");
        runQuiet("ALTER TABLE demande_projet ADD COLUMN tache_creee_id BIGINT UNSIGNED NULL");
        runQuiet("UPDATE demande_projet SET type = 'NOUVEAU_PROJET' WHERE type IS NULL OR type = ''");
        runQuiet("ALTER TABLE demande_projet MODIFY COLUMN type VARCHAR(30) NOT NULL DEFAULT 'NOUVEAU_PROJET'");

        // Réunions : Présentiel & En ligne, clôture et rappels
        runQuiet("ALTER TABLE reunion ADD COLUMN lieu_nom VARCHAR(255) NULL");
        runQuiet("ALTER TABLE reunion ADD COLUMN lieu_adresse VARCHAR(255) NULL");
        runQuiet("ALTER TABLE reunion ADD COLUMN lieu_ville VARCHAR(100) NULL");
        runQuiet("ALTER TABLE reunion ADD COLUMN lieu_complement VARCHAR(255) NULL");
        runQuiet("ALTER TABLE reunion ADD COLUMN rappel_envoye BOOLEAN NOT NULL DEFAULT FALSE");
        runQuiet("ALTER TABLE reunion ADD COLUMN rappel_participants_migres BOOLEAN NOT NULL DEFAULT FALSE");
        runQuiet("ALTER TABLE reunion ADD COLUMN rappel_minutes INT NOT NULL DEFAULT 60");
        runQuiet("ALTER TABLE reunion ADD COLUMN motif_annulation TEXT NULL");
        runQuiet("ALTER TABLE reunion ADD COLUMN time_zone VARCHAR(64) NULL DEFAULT 'Africa/Casablanca'");
        runQuiet("ALTER TABLE reunion_participant ADD COLUMN motif_refus TEXT NULL");
        runQuiet("ALTER TABLE reunion_participant ADD COLUMN rappel_notification_envoye BOOLEAN NOT NULL DEFAULT FALSE");
        runQuiet("ALTER TABLE reunion_participant ADD COLUMN rappel_email_envoye BOOLEAN NOT NULL DEFAULT FALSE");
        runQuiet("UPDATE reunion_participant rp JOIN reunion r ON r.id = rp.reunion_id SET rp.rappel_notification_envoye = TRUE WHERE r.rappel_envoye = TRUE AND r.rappel_participants_migres = FALSE");
        runQuiet("UPDATE reunion SET rappel_participants_migres = TRUE WHERE rappel_envoye = TRUE AND rappel_participants_migres = FALSE");
        runQuiet("UPDATE reunion SET type = 'EN_LIGNE' WHERE type IN ('CONFERENCE', 'VISIO')");
        runQuiet("UPDATE reunion SET type = 'PRESENTIEL' WHERE type IN ('PRESENTIELLE')");

        // Espace entreprise : dernière lecture d'un fil de discussion par volet.
        runQuiet("CREATE TABLE IF NOT EXISTS message_lecture_volet ("
                + "id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT, "
                + "utilisateur_id BIGINT UNSIGNED NOT NULL, "
                + "volet_id BIGINT UNSIGNED NOT NULL, "
                + "derniere_lecture_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, "
                + "PRIMARY KEY (id), "
                + "UNIQUE KEY uq_message_lecture_volet (utilisateur_id, volet_id), "
                + "CONSTRAINT fk_message_lecture_volet_utilisateur FOREIGN KEY (utilisateur_id) REFERENCES utilisateur (id), "
                + "CONSTRAINT fk_message_lecture_volet_volet FOREIGN KEY (volet_id) REFERENCES volet (id)"
                + ") ENGINE=InnoDB");
        runQuiet("ALTER TABLE message ADD COLUMN edited_at DATETIME NULL");

        // Fiabilité : les colonnes de tache doivent rester nullable pour ne pas
        // bloquer une base existante (ddl-auto=update ne rétrograde jamais une colonne).
        runQuiet("ALTER TABLE tache MODIFY COLUMN titre VARCHAR(255) NULL");
        runQuiet("ALTER TABLE tache MODIFY COLUMN statut VARCHAR(50) NULL DEFAULT 'A_FAIRE'");
        runQuiet("ALTER TABLE tache MODIFY COLUMN priorite VARCHAR(50) NULL DEFAULT 'NORMALE'");
        runQuiet("ALTER TABLE tache MODIFY COLUMN auteur_id BIGINT UNSIGNED NULL");
        runQuiet("ALTER TABLE tache MODIFY COLUMN responsable_id BIGINT UNSIGNED NULL");

        log.info("Schéma collaboration (sujets d'échange) aligné.");
    }

    private void runQuiet(String sql) {
        try {
            jdbcTemplate.execute(sql);
        } catch (Exception e) {
            log.warn("Migration ignorée (déjà appliquée ou non applicable): {} — {}", sql, e.getMessage());
        }
    }
}
