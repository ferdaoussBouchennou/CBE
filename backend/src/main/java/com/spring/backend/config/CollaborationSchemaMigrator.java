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
        runQuiet("ALTER TABLE workflow_modele ADD COLUMN archive BOOLEAN NOT NULL DEFAULT FALSE");
        runQuiet("CREATE TABLE IF NOT EXISTS workflow_instance (id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT, volet_id BIGINT UNSIGNED NOT NULL, modele_id BIGINT UNSIGNED NULL, nom VARCHAR(255) NOT NULL, statut VARCHAR(20) NOT NULL DEFAULT 'ACTIF', active_volet_id BIGINT UNSIGNED NULL, created_by BIGINT UNSIGNED NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP, closed_at DATETIME NULL, PRIMARY KEY (id), UNIQUE KEY uq_workflow_active_volet (active_volet_id), CONSTRAINT fk_workflow_instance_volet FOREIGN KEY (volet_id) REFERENCES volet (id), CONSTRAINT fk_workflow_instance_user FOREIGN KEY (created_by) REFERENCES utilisateur (id)) ENGINE=InnoDB");
        runQuiet("ALTER TABLE workflow_etape ADD COLUMN workflow_instance_id BIGINT UNSIGNED NULL");
        runQuiet("ALTER TABLE workflow_etape ADD COLUMN description TEXT NULL");
        runQuiet("ALTER TABLE workflow_etape ADD CONSTRAINT fk_workflow_etape_instance FOREIGN KEY (workflow_instance_id) REFERENCES workflow_instance (id)");
        runQuiet("INSERT INTO workflow_instance (volet_id, nom, statut, active_volet_id, created_at, updated_at) SELECT v.id, 'Workflow existant', 'ACTIF', v.id, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP FROM volet v JOIN workflow_etape e ON e.volet_id = v.id AND e.workflow_instance_id IS NULL GROUP BY v.id");
        runQuiet("UPDATE workflow_etape e JOIN workflow_instance w ON w.volet_id = e.volet_id AND w.statut = 'ACTIF' SET e.workflow_instance_id = w.id WHERE e.workflow_instance_id IS NULL");
        runQuiet("ALTER TABLE echange_evenement ADD INDEX idx_echange_sujet (sujet_id, created_at)");

        runQuiet("ALTER TABLE workflow_etape ADD COLUMN valide_par_entreprise BOOLEAN DEFAULT FALSE");
        runQuiet("ALTER TABLE workflow_etape ADD COLUMN entreprise_validateur_nom VARCHAR(255) NULL");

        // Invitations de compte: aucun mot de passe n'est créé avant l'acceptation.
        runQuiet("ALTER TABLE utilisateur MODIFY COLUMN mot_de_passe_hash VARCHAR(255) NULL");
        runQuiet("ALTER TABLE utilisateur ADD COLUMN reset_token_type VARCHAR(20) NULL");
        runQuiet("ALTER TABLE utilisateur ADD COLUMN session_version BIGINT NOT NULL DEFAULT 0");
        runQuiet("ALTER TABLE utilisateur ADD COLUMN password_changed_at DATETIME NULL");
        runQuiet("ALTER TABLE utilisateur ADD COLUMN notification_etape BOOLEAN NOT NULL DEFAULT TRUE");
        runQuiet("ALTER TABLE utilisateur ADD COLUMN notification_message BOOLEAN NOT NULL DEFAULT TRUE");
        runQuiet("ALTER TABLE utilisateur ADD COLUMN notification_reunion BOOLEAN NOT NULL DEFAULT TRUE");
        runQuiet("ALTER TABLE utilisateur ADD COLUMN notification_tache BOOLEAN NOT NULL DEFAULT TRUE");
        runQuiet("ALTER TABLE utilisateur ADD COLUMN notification_demande BOOLEAN NOT NULL DEFAULT TRUE");
        runQuiet("UPDATE utilisateur SET actif = FALSE, mot_de_passe_hash = NULL, mdp_temp_expire_at = NULL, reset_token_hash = NULL, reset_token_expires_at = NULL, reset_token_type = 'INVITATION' WHERE actif = TRUE AND must_change_password = TRUE");
        runQuiet("ALTER TABLE workflow_etape ADD COLUMN entreprise_valide_at DATETIME NULL");
        runQuiet("ALTER TABLE workflow_etape ADD COLUMN valide_par_tiers BOOLEAN DEFAULT FALSE");
        runQuiet("ALTER TABLE workflow_etape ADD COLUMN tiers_validateur_nom VARCHAR(255) NULL");
        runQuiet("ALTER TABLE workflow_etape ADD COLUMN tiers_valide_at DATETIME NULL");

        runQuiet("UPDATE projet SET statut = 'ACTIF' WHERE UPPER(statut) IN ('EN_COURS','PLANIFIE','PLANIFIÉ','PLANIFIEE','A_VALIDER','EN_ATTENTE')");
        runQuiet("UPDATE projet SET statut = 'EN_PAUSE' WHERE UPPER(statut) IN ('EN PAUSE','EN-PAUSE')");
        runQuiet("UPDATE projet SET statut = 'ARCHIVE' WHERE UPPER(statut) IN ('CLOTURE','TERMINE','TERMINÉ','ARCHIVE')");
        runQuiet("UPDATE workflow_etape SET statut = 'EN_REVISION' WHERE statut = 'REJETEE'");
        runQuiet("UPDATE workflow_etape e JOIN workflow_instance w ON w.id = e.workflow_instance_id SET e.statut = 'A_VENIR' WHERE e.statut = 'EN_COURS' AND e.ordre > (SELECT MIN(x.ordre) FROM workflow_etape x WHERE x.workflow_instance_id = e.workflow_instance_id AND x.statut IN ('EN_COURS','EN_ATTENTE_VALIDATION','EN_REVISION'))");
        runQuiet("UPDATE workflow_etape e JOIN workflow_instance w ON w.id = e.workflow_instance_id AND w.statut = 'ACTIF' JOIN volet v ON v.id = e.volet_id AND v.statut = 'ACTIF' LEFT JOIN workflow_etape p ON p.workflow_instance_id = e.workflow_instance_id AND p.ordre < e.ordre AND p.statut NOT IN ('VALIDEE','APPROUVE') SET e.statut = 'EN_ATTENTE_VALIDATION', e.updated_at = CURRENT_TIMESTAMP WHERE e.statut = 'EN_COURS' AND (UPPER(e.role_autorise) LIKE '%CLIENT%' OR UPPER(e.role_autorise) LIKE '%PARTENAIRE%' OR UPPER(e.role_autorise) LIKE '%DOUBLE%') AND (e.decision_action IS NULL OR UPPER(e.decision_action) NOT IN ('REFUSER','REJETER','DEMANDER_MODIFICATION','CORRECTION_EN_COURS')) AND p.id IS NULL");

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
        runQuiet("CREATE TABLE IF NOT EXISTS demande_piece_jointe ("
                + "id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT, "
                + "demande_id BIGINT UNSIGNED NOT NULL, "
                + "nom_original VARCHAR(255) NOT NULL, "
                + "chemin_stockage VARCHAR(1000) NOT NULL, "
                + "type_mime VARCHAR(150) NULL, "
                + "taille BIGINT NOT NULL, "
                + "uploaded_by BIGINT UNSIGNED NOT NULL, "
                + "created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, "
                + "PRIMARY KEY (id), INDEX idx_demande_piece_jointe_demande (demande_id), "
                + "CONSTRAINT fk_demande_piece_demande FOREIGN KEY (demande_id) REFERENCES demande_projet (id), "
                + "CONSTRAINT fk_demande_piece_user FOREIGN KEY (uploaded_by) REFERENCES utilisateur (id)"
                + ") ENGINE=InnoDB");
        runQuiet("CREATE TABLE IF NOT EXISTS tache_piece_jointe ("
                + "id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT, tache_id BIGINT UNSIGNED NOT NULL, commentaire_id BIGINT UNSIGNED NULL, "
                + "nom_original VARCHAR(255) NOT NULL, chemin_stockage VARCHAR(1000) NOT NULL, type_mime VARCHAR(150) NULL, taille BIGINT NOT NULL, "
                + "uploaded_by BIGINT UNSIGNED NOT NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY (id), INDEX idx_tache_piece_tache (tache_id), "
                + "CONSTRAINT fk_tache_piece_tache FOREIGN KEY (tache_id) REFERENCES tache (id), "
                + "CONSTRAINT fk_tache_piece_user FOREIGN KEY (uploaded_by) REFERENCES utilisateur (id)"
                + ") ENGINE=InnoDB");

        // Réunions : Présentiel & En ligne, clôture et rappels
        runQuiet("ALTER TABLE document ADD COLUMN reunion_id BIGINT UNSIGNED NULL");
        runQuiet("CREATE INDEX idx_document_reunion ON document (reunion_id)");
        runQuiet("ALTER TABLE document ADD CONSTRAINT fk_document_reunion FOREIGN KEY (reunion_id) REFERENCES reunion (id)");
        runQuiet("ALTER TABLE reunion ADD COLUMN lieu_nom VARCHAR(255) NULL");
        runQuiet("ALTER TABLE reunion ADD COLUMN lieu_adresse VARCHAR(255) NULL");
        runQuiet("ALTER TABLE reunion ADD COLUMN lieu_ville VARCHAR(100) NULL");
        runQuiet("ALTER TABLE reunion ADD COLUMN lieu_complement VARCHAR(255) NULL");
        runQuiet("ALTER TABLE reunion ADD COLUMN lieu_latitude DOUBLE NULL");
        runQuiet("ALTER TABLE reunion ADD COLUMN lieu_longitude DOUBLE NULL");
        runQuiet("ALTER TABLE reunion ADD COLUMN lieu_modifie_at DATETIME NULL");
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

        // Dossier de clôture et livrables
        runQuiet("CREATE TABLE IF NOT EXISTS dossier_cloture ("
                + "id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT, "
                + "projet_id BIGINT UNSIGNED NOT NULL, "
                + "cree_par BIGINT UNSIGNED NOT NULL, "
                + "contenu_json LONGTEXT NOT NULL, "
                + "created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, "
                + "PRIMARY KEY (id), "
                + "UNIQUE KEY uq_dossier_cloture_projet (projet_id), "
                + "CONSTRAINT fk_dossier_cloture_projet FOREIGN KEY (projet_id) REFERENCES projet (id), "
                + "CONSTRAINT fk_dossier_cloture_cree_par FOREIGN KEY (cree_par) REFERENCES utilisateur (id)"
                + ") ENGINE=InnoDB");

        runQuiet("CREATE TABLE IF NOT EXISTS livrable ("
                + "id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT, "
                + "projet_id BIGINT UNSIGNED NOT NULL, "
                + "volet_id BIGINT UNSIGNED NOT NULL, "
                + "titre VARCHAR(255) NOT NULL, "
                + "description TEXT NULL, "
                + "statut VARCHAR(50) NOT NULL DEFAULT 'EN_ATTENTE', "
                + "created_by BIGINT UNSIGNED NOT NULL, "
                + "created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, "
                + "PRIMARY KEY (id), "
                + "CONSTRAINT fk_livrable_projet FOREIGN KEY (projet_id) REFERENCES projet (id), "
                + "CONSTRAINT fk_livrable_volet FOREIGN KEY (volet_id) REFERENCES volet (id), "
                + "CONSTRAINT fk_livrable_created_by FOREIGN KEY (created_by) REFERENCES utilisateur (id)"
                + ") ENGINE=InnoDB");

        runQuiet("CREATE TABLE IF NOT EXISTS livrable_version ("
                + "id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT, "
                + "livrable_id BIGINT UNSIGNED NOT NULL, "
                + "numero INT NOT NULL, "
                + "document_id BIGINT UNSIGNED NOT NULL, "
                + "soumis_par BIGINT UNSIGNED NOT NULL, "
                + "commentaire_soumission TEXT NULL, "
                + "commentaire_reponse TEXT NULL, "
                + "repondu_par BIGINT UNSIGNED NULL, "
                + "repondu_le DATETIME NULL, "
                + "statut VARCHAR(50) NOT NULL DEFAULT 'EN_ATTENTE', "
                + "created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, "
                + "PRIMARY KEY (id), "
                + "CONSTRAINT fk_livrable_version_livrable FOREIGN KEY (livrable_id) REFERENCES livrable (id), "
                + "CONSTRAINT fk_livrable_version_document FOREIGN KEY (document_id) REFERENCES document (id), "
                + "CONSTRAINT fk_livrable_version_soumis_par FOREIGN KEY (soumis_par) REFERENCES utilisateur (id), "
                + "CONSTRAINT fk_livrable_version_repondu_par FOREIGN KEY (repondu_par) REFERENCES utilisateur (id)"
                + ") ENGINE=InnoDB");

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
