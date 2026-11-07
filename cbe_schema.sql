-- =====================================================================
-- CBE (Company Business Exchange) - Schéma MySQL 8.0.16+ (14 tables)
-- Moteur InnoDB, utf8mb4. Aucune suppression en cascade (RG-04, RG-10) :
-- les données sont désactivées / supprimées logiquement, jamais effacées.
-- =====================================================================

CREATE DATABASE IF NOT EXISTS cbe
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;
USE cbe;

SET NAMES utf8mb4;

-- ---------------------------------------------------------------------
-- 1. entreprise
-- ---------------------------------------------------------------------
CREATE TABLE entreprise (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  nom         VARCHAR(255)    NOT NULL,
  secteur     VARCHAR(100)    NULL,
  taille      ENUM('1-10','11-50','51-200','201-500','500+') NOT NULL DEFAULT '1-10',
  pays        CHAR(2)         NOT NULL DEFAULT 'MA',          -- code ISO 3166-1
  adresse     VARCHAR(500)    NULL,
  created_at  DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 2. utilisateur (Admin, Manager, Client, Partenaire)
-- ---------------------------------------------------------------------
CREATE TABLE utilisateur (
  id                      BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  entreprise_id           BIGINT UNSIGNED NOT NULL,
  email                   VARCHAR(255)    NOT NULL,
  mot_de_passe_hash       VARCHAR(255)    NOT NULL,
  nom                     VARCHAR(100)    NOT NULL,
  prenom                  VARCHAR(100)    NOT NULL,
  telephone               VARCHAR(30)     NULL,
  role                    ENUM('ENTREPRISE','CLIENT','PARTENAIRE') NOT NULL,
  profil                  ENUM('ADMIN','MANAGER') NULL,         -- NULL pour CLIENT / PARTENAIRE
  actif                   TINYINT(1)      NOT NULL DEFAULT 1,
  must_change_password    TINYINT(1)      NOT NULL DEFAULT 0,
  mdp_temp_expire_at      DATETIME        NULL,
  reset_token_hash        VARCHAR(255)    NULL,
  reset_token_expires_at  DATETIME        NULL,
  derniere_connexion      DATETIME        NULL,
  created_by              BIGINT UNSIGNED NULL,                 -- NULL pour le 1er Admin (inscription)
  raison_sociale          VARCHAR(255)    NULL,                 -- CLIENT / PARTENAIRE uniquement
  created_at              DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at              DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  -- Un seul Admin par entreprise (RG-07) : colonne générée + index unique
  admin_unique            BIGINT UNSIGNED
      GENERATED ALWAYS AS (CASE WHEN profil = 'ADMIN' THEN entreprise_id END) STORED,
  PRIMARY KEY (id),
  UNIQUE KEY uq_utilisateur_email (email),                       -- RG-11
  UNIQUE KEY uq_utilisateur_admin (admin_unique),
  KEY idx_utilisateur_entreprise (entreprise_id, role),
  CONSTRAINT fk_utilisateur_entreprise FOREIGN KEY (entreprise_id) REFERENCES entreprise (id),
  CONSTRAINT fk_utilisateur_created_by FOREIGN KEY (created_by)    REFERENCES utilisateur (id),
  CONSTRAINT ck_utilisateur_profil CHECK (
       (role = 'ENTREPRISE' AND profil IS NOT NULL)
    OR (role <> 'ENTREPRISE' AND profil IS NULL)
  ),
  CONSTRAINT ck_utilisateur_raison_sociale CHECK (
       role = 'ENTREPRISE' OR raison_sociale IS NOT NULL
  )
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 3. workflow_modele (gabarit réutilisable ; étapes en JSON)
-- etapes = [{ordre, nom, role_autorise, conditions_passage, actions_possibles}, ...]
-- ---------------------------------------------------------------------
CREATE TABLE workflow_modele (
  id             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  entreprise_id  BIGINT UNSIGNED NOT NULL,
  nom            VARCHAR(255)    NOT NULL,
  description    TEXT            NULL,
  etapes         JSON            NOT NULL,
  created_at     DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_workflow_modele_entreprise (entreprise_id),
  CONSTRAINT fk_workflow_modele_entreprise FOREIGN KEY (entreprise_id) REFERENCES entreprise (id),
  CONSTRAINT ck_workflow_modele_etapes CHECK (JSON_VALID(etapes))
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 4. projet (0..N managers, 1 client obligatoire, 0..N partenaires via volet)
-- Les profils/roles et l'appartenance à l'entreprise sont contrôlés dans le service.
-- ---------------------------------------------------------------------
CREATE TABLE projet (
  id             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  entreprise_id  BIGINT UNSIGNED NOT NULL,
  manager_id     BIGINT UNSIGNED NULL, -- compatibilité ancienne API, manager principal éventuel
  client_id      BIGINT UNSIGNED NOT NULL,
  modele_id      BIGINT UNSIGNED NULL,
  nom            VARCHAR(255)    NOT NULL,
  code           VARCHAR(50)     NULL,
  description    TEXT            NULL,
  statut         ENUM('ACTIF','EN_PAUSE','ARCHIVE') NOT NULL DEFAULT 'ACTIF',
  date_debut     DATE            NULL,
  date_fin       DATE            NULL,
  created_by     BIGINT UNSIGNED NOT NULL,
  created_at     DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_projet_entreprise_code (entreprise_id, code),
  KEY idx_projet_entreprise (entreprise_id, statut),
  KEY idx_projet_manager (manager_id),
  KEY idx_projet_client (client_id),
  CONSTRAINT fk_projet_entreprise FOREIGN KEY (entreprise_id) REFERENCES entreprise (id),
  CONSTRAINT fk_projet_manager    FOREIGN KEY (manager_id)    REFERENCES utilisateur (id),
  CONSTRAINT fk_projet_client     FOREIGN KEY (client_id)     REFERENCES utilisateur (id),
  CONSTRAINT fk_projet_modele     FOREIGN KEY (modele_id)     REFERENCES workflow_modele (id),
  CONSTRAINT fk_projet_created_by FOREIGN KEY (created_by)    REFERENCES utilisateur (id),
  CONSTRAINT ck_projet_dates CHECK (date_fin IS NULL OR date_debut IS NULL OR date_fin >= date_debut)
) ENGINE=InnoDB;

-- Une association manager/projet unique; un manager peut être lié à plusieurs projets.
CREATE TABLE projet_manager (
  projet_id      BIGINT UNSIGNED NOT NULL,
  manager_id     BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (projet_id, manager_id),
  CONSTRAINT fk_projet_manager_projet FOREIGN KEY (projet_id) REFERENCES projet (id),
  CONSTRAINT fk_projet_manager_utilisateur FOREIGN KEY (manager_id) REFERENCES utilisateur (id)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 5. volet (1 volet CLIENT par projet + 1 volet PARTENAIRE par partenaire)
-- partenaire_id -> utilisateur(role PARTENAIRE) : à contrôler dans le service.
-- ---------------------------------------------------------------------
CREATE TABLE volet (
  id             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  projet_id      BIGINT UNSIGNED NOT NULL,
  type           ENUM('CLIENT','PARTENAIRE') NOT NULL,
  partenaire_id  BIGINT UNSIGNED NULL,                           -- NULL si volet CLIENT
  partenaire_actif_id BIGINT UNSIGNED NULL,                      -- NULL pour historique fermé; unicité active
  statut         ENUM('ACTIF','FERME') NOT NULL DEFAULT 'ACTIF', -- RG-20
  closed_at      DATETIME        NULL,
  created_at     DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  -- Un seul volet CLIENT par projet (RG-01) : colonne générée + index unique
  client_unique  BIGINT UNSIGNED
      GENERATED ALWAYS AS (CASE WHEN type = 'CLIENT' THEN projet_id END) STORED,
  PRIMARY KEY (id),
  UNIQUE KEY uq_volet_id_projet (id, projet_id),                 -- cible des FK composites
  UNIQUE KEY uq_volet_projet_partenaire (projet_id, partenaire_id),
  UNIQUE KEY uq_volet_partenaire_actif (projet_id, partenaire_actif_id),
  UNIQUE KEY uq_volet_client (client_unique),
  KEY idx_volet_partenaire (partenaire_id),
  CONSTRAINT fk_volet_projet     FOREIGN KEY (projet_id)     REFERENCES projet (id),
  CONSTRAINT fk_volet_partenaire FOREIGN KEY (partenaire_id) REFERENCES utilisateur (id),
  CONSTRAINT ck_volet_type CHECK (
       (type = 'CLIENT'     AND partenaire_id IS NULL)
    OR (type = 'PARTENAIRE' AND partenaire_id IS NOT NULL)
  )
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 6. workflow_etape = sujet d'échange indépendant (pas un pipeline projet)
-- statut : EN_COURS, EN_ATTENTE_VALIDATION, VALIDEE, EN_REVISION
-- ---------------------------------------------------------------------
CREATE TABLE workflow_etape (
  id                    BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  volet_id              BIGINT UNSIGNED NOT NULL,
  ordre                 INT UNSIGNED    NOT NULL,
  nom                   VARCHAR(255)    NOT NULL,
  role_autorise         ENUM('ENTREPRISE','CLIENT','PARTENAIRE') NOT NULL,
  conditions_passage    TEXT            NULL,
  actions_possibles     SET('APPROUVER','REJETER','MODIFIER') NOT NULL DEFAULT 'APPROUVER,REJETER',
  statut                ENUM('EN_COURS','EN_ATTENTE_VALIDATION','VALIDEE','EN_REVISION') NOT NULL DEFAULT 'EN_COURS',
  decision_action       ENUM('APPROUVER','REJETER','MODIFIER') NULL,
  decision_par          BIGINT UNSIGNED NULL,
  decision_at           DATETIME        NULL,
  decision_commentaire  TEXT            NULL,
  created_at            DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at            DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_workflow_etape_ordre (volet_id, ordre),
  KEY idx_workflow_etape_statut (volet_id, statut),
  CONSTRAINT fk_workflow_etape_volet FOREIGN KEY (volet_id)     REFERENCES volet (id),
  CONSTRAINT fk_workflow_etape_par   FOREIGN KEY (decision_par) REFERENCES utilisateur (id)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 6b. echange_evenement (fil d'actualité immuable d'un sujet)
-- ---------------------------------------------------------------------
CREATE TABLE echange_evenement (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  sujet_id      BIGINT UNSIGNED NOT NULL,
  volet_id      BIGINT UNSIGNED NOT NULL,
  projet_id     BIGINT UNSIGNED NOT NULL,
  auteur_id     BIGINT UNSIGNED NOT NULL,
  type          VARCHAR(50)     NOT NULL,
  contenu       TEXT            NULL,
  document_id   BIGINT UNSIGNED NULL,
  statut_apres  VARCHAR(50)     NULL,
  created_at    DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_echange_sujet (sujet_id, created_at),
  KEY idx_echange_volet (volet_id, created_at),
  CONSTRAINT fk_echange_sujet  FOREIGN KEY (sujet_id)  REFERENCES workflow_etape (id),
  CONSTRAINT fk_echange_volet  FOREIGN KEY (volet_id)  REFERENCES volet (id),
  CONSTRAINT fk_echange_projet FOREIGN KEY (projet_id) REFERENCES projet (id),
  CONSTRAINT fk_echange_auteur FOREIGN KEY (auteur_id) REFERENCES utilisateur (id)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 7. tache (rattachée à un projet ET à un volet de ce projet, RG-06)
-- ---------------------------------------------------------------------
CREATE TABLE tache (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  projet_id       BIGINT UNSIGNED NOT NULL,
  volet_id        BIGINT UNSIGNED NOT NULL,
  titre           VARCHAR(255)    NOT NULL,
  description     TEXT            NULL,
  statut          ENUM('A_FAIRE','EN_COURS','TERMINEE') NOT NULL DEFAULT 'A_FAIRE',
  priorite        ENUM('BASSE','NORMALE','HAUTE')       NOT NULL DEFAULT 'NORMALE',
  date_echeance   DATE            NULL,
  auteur_id       BIGINT UNSIGNED NOT NULL,
  responsable_id  BIGINT UNSIGNED NOT NULL,
  created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_tache_id_volet (id, volet_id),                   -- cible des FK composites
  KEY idx_tache_projet (projet_id),
  KEY idx_tache_responsable (responsable_id, statut),
  KEY idx_tache_echeance (statut, date_echeance),
  CONSTRAINT fk_tache_volet       FOREIGN KEY (volet_id, projet_id) REFERENCES volet (id, projet_id),
  CONSTRAINT fk_tache_auteur      FOREIGN KEY (auteur_id)      REFERENCES utilisateur (id),
  CONSTRAINT fk_tache_responsable FOREIGN KEY (responsable_id) REFERENCES utilisateur (id)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 8. reunion (date_fin = date_debut + 1h par défaut, calculé par le service, RG-12)
-- ---------------------------------------------------------------------
CREATE TABLE reunion (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  projet_id       BIGINT UNSIGNED NOT NULL,
  volet_id        BIGINT UNSIGNED NOT NULL,
  titre           VARCHAR(255)    NOT NULL,
  description     TEXT            NULL,
  date_debut      DATETIME        NOT NULL,
  date_fin        DATETIME        NOT NULL,
  lien_visio      VARCHAR(500)    NULL,
  statut          ENUM('PLANIFIEE','CLOTUREE','ANNULEE') NOT NULL DEFAULT 'PLANIFIEE',
  compte_rendu    TEXT            NULL,
  auteur_id       BIGINT UNSIGNED NOT NULL,
  rappel_envoye   TINYINT(1)      NOT NULL DEFAULT 0,
  created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_reunion_projet (projet_id),
  KEY idx_reunion_volet (volet_id, date_debut),
  KEY idx_reunion_cloture (statut, date_fin),                    -- @Scheduled (clôture)
  KEY idx_reunion_rappel (statut, rappel_envoye, date_debut),    -- @Scheduled (rappels)
  CONSTRAINT fk_reunion_volet  FOREIGN KEY (volet_id, projet_id) REFERENCES volet (id, projet_id),
  CONSTRAINT fk_reunion_auteur FOREIGN KEY (auteur_id) REFERENCES utilisateur (id),
  CONSTRAINT ck_reunion_dates CHECK (date_fin > date_debut)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 9. reunion_participant
-- ---------------------------------------------------------------------
CREATE TABLE reunion_participant (
  reunion_id      BIGINT UNSIGNED NOT NULL,
  utilisateur_id  BIGINT UNSIGNED NOT NULL,
  reponse         ENUM('EN_ATTENTE','ACCEPTE','REFUSE') NOT NULL DEFAULT 'EN_ATTENTE',
  responded_at    DATETIME        NULL,
  created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (reunion_id, utilisateur_id),
  KEY idx_reunion_participant_user (utilisateur_id),
  CONSTRAINT fk_rp_reunion     FOREIGN KEY (reunion_id)     REFERENCES reunion (id),
  CONSTRAINT fk_rp_utilisateur FOREIGN KEY (utilisateur_id) REFERENCES utilisateur (id)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 10. message (fil = volet ; tache_id renseigné = commentaire de tâche)
-- Modifications tracées par edited_at ; suppressions logiques par supprime_at/supprime_par.
-- ---------------------------------------------------------------------
CREATE TABLE message (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  volet_id      BIGINT UNSIGNED NOT NULL,
  tache_id      BIGINT UNSIGNED NULL,
  auteur_id     BIGINT UNSIGNED NOT NULL,
  contenu       TEXT            NOT NULL,
  supprime      TINYINT(1)      NOT NULL DEFAULT 0,
  supprime_par  BIGINT UNSIGNED NULL,
  supprime_at   DATETIME        NULL,
  edited_at     DATETIME        NULL,
  created_at    DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_message_volet (volet_id, created_at),
  KEY idx_message_tache (tache_id, created_at),
  KEY idx_message_auteur (auteur_id),
  CONSTRAINT fk_message_volet        FOREIGN KEY (volet_id)            REFERENCES volet (id),
  CONSTRAINT fk_message_tache        FOREIGN KEY (tache_id, volet_id)  REFERENCES tache (id, volet_id),
  CONSTRAINT fk_message_auteur       FOREIGN KEY (auteur_id)           REFERENCES utilisateur (id),
  CONSTRAINT fk_message_supprime_par FOREIGN KEY (supprime_par)        REFERENCES utilisateur (id)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 11. volet_lecture (indicateur de non-lus : 1 ligne par utilisateur et par volet)
-- Mise à jour : INSERT ... ON DUPLICATE KEY UPDATE derniere_lecture_at = NOW()
-- ---------------------------------------------------------------------
CREATE TABLE volet_lecture (
  volet_id             BIGINT UNSIGNED NOT NULL,
  utilisateur_id       BIGINT UNSIGNED NOT NULL,
  derniere_lecture_at  DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (volet_id, utilisateur_id),
  KEY idx_volet_lecture_user (utilisateur_id),
  CONSTRAINT fk_vl_volet       FOREIGN KEY (volet_id)       REFERENCES volet (id),
  CONSTRAINT fk_vl_utilisateur FOREIGN KEY (utilisateur_id) REFERENCES utilisateur (id)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 12. document (suppression logique + rétention, RG-04)
-- ---------------------------------------------------------------------
CREATE TABLE document (
  id               BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  projet_id        BIGINT UNSIGNED NOT NULL,
  volet_id         BIGINT UNSIGNED NOT NULL,
  tache_id         BIGINT UNSIGNED NULL,                         -- pièce jointe de tâche
  nom              VARCHAR(255)    NOT NULL,
  chemin_stockage  VARCHAR(500)    NOT NULL,
  type_mime        VARCHAR(150)    NULL,
  taille           BIGINT UNSIGNED NOT NULL DEFAULT 0,           -- en octets
  depose_par       BIGINT UNSIGNED NOT NULL,
  supprime         TINYINT(1)      NOT NULL DEFAULT 0,
  supprime_at      DATETIME        NULL,
  purge_apres      DATETIME        NULL,
  created_at       DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at       DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_document_projet (projet_id),
  KEY idx_document_volet (volet_id, supprime, created_at),
  KEY idx_document_tache (tache_id),
  KEY idx_document_purge (supprime, purge_apres),
  CONSTRAINT fk_document_volet  FOREIGN KEY (volet_id, projet_id) REFERENCES volet (id, projet_id),
  CONSTRAINT fk_document_tache  FOREIGN KEY (tache_id, volet_id)  REFERENCES tache (id, volet_id),
  CONSTRAINT fk_document_depose FOREIGN KEY (depose_par)          REFERENCES utilisateur (id)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 13. notification
-- ---------------------------------------------------------------------
CREATE TABLE notification (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  destinataire_id BIGINT UNSIGNED NOT NULL,
  type            VARCHAR(50)     NOT NULL,
  titre           VARCHAR(255)    NOT NULL,
  contenu         TEXT            NULL,
  projet_id       BIGINT UNSIGNED NULL,
  volet_id        BIGINT UNSIGNED NULL,
  entite_type     VARCHAR(50)     NULL,
  entite_id       BIGINT UNSIGNED NULL,
  lue             TINYINT(1)      NOT NULL DEFAULT 0,
  created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_notification_destinataire (destinataire_id, lue, created_at),
  CONSTRAINT fk_notification_destinataire FOREIGN KEY (destinataire_id) REFERENCES utilisateur (id),
  CONSTRAINT fk_notification_projet       FOREIGN KEY (projet_id)       REFERENCES projet (id),
  CONSTRAINT fk_notification_volet        FOREIGN KEY (volet_id)        REFERENCES volet (id)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 14. journal_audit (immuable : insertion uniquement)
-- ---------------------------------------------------------------------
CREATE TABLE journal_audit (
  id             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  entreprise_id  BIGINT UNSIGNED NOT NULL,
  utilisateur_id BIGINT UNSIGNED NOT NULL,
  projet_id      BIGINT UNSIGNED NULL,
  volet_id       BIGINT UNSIGNED NULL,
  action         VARCHAR(100)    NOT NULL,
  entite_type    VARCHAR(50)     NULL,
  entite_id      BIGINT UNSIGNED NULL,
  details        JSON            NULL,
  ip             VARCHAR(45)     NULL,                           -- IPv4 / IPv6
  created_at     DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_audit_projet (projet_id, created_at),
  KEY idx_audit_volet (volet_id, created_at),
  KEY idx_audit_entreprise (entreprise_id, created_at),
  KEY idx_audit_utilisateur (utilisateur_id, created_at),
  CONSTRAINT fk_audit_entreprise  FOREIGN KEY (entreprise_id)  REFERENCES entreprise (id),
  CONSTRAINT fk_audit_utilisateur FOREIGN KEY (utilisateur_id) REFERENCES utilisateur (id),
  CONSTRAINT fk_audit_projet      FOREIGN KEY (projet_id)      REFERENCES projet (id),
  CONSTRAINT fk_audit_volet       FOREIGN KEY (volet_id)       REFERENCES volet (id)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- Vue : timeline d'un projet / d'un volet (filtrer par projet_id et volet_id)
-- ---------------------------------------------------------------------
CREATE OR REPLACE VIEW v_timeline AS
SELECT a.id, a.projet_id, a.volet_id, a.created_at, a.action,
       a.entite_type, a.entite_id, a.details,
       u.prenom, u.nom
FROM journal_audit a
JOIN utilisateur u ON u.id = a.utilisateur_id
WHERE a.projet_id IS NOT NULL;

-- ---------------------------------------------------------------------
-- Espace client
-- ---------------------------------------------------------------------
CREATE TABLE lu_marquage (
  id             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  utilisateur_id BIGINT UNSIGNED NOT NULL,
  type           VARCHAR(50)     NOT NULL,
  ref            VARCHAR(100)    NOT NULL,
  lu_at          DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_lu_marquage (utilisateur_id, type, ref),
  CONSTRAINT fk_lu_marquage_utilisateur FOREIGN KEY (utilisateur_id) REFERENCES utilisateur (id)
) ENGINE=InnoDB;

CREATE TABLE message_lecture (
  id                  BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  utilisateur_id      BIGINT UNSIGNED NOT NULL,
  projet_id           BIGINT UNSIGNED NOT NULL,
  derniere_lecture_at DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_message_lecture (utilisateur_id, projet_id),
  CONSTRAINT fk_message_lecture_utilisateur FOREIGN KEY (utilisateur_id) REFERENCES utilisateur (id),
  CONSTRAINT fk_message_lecture_projet      FOREIGN KEY (projet_id)      REFERENCES projet (id)
) ENGINE=InnoDB;
