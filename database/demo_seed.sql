-- Jeu de démonstration CBE (MySQL 8+).
-- À exécuter après le démarrage du backend une première fois : Hibernate et
-- CollaborationSchemaMigrator créent les tables ajoutées depuis cbe_schema.sql.
-- Les identifiants 91001+ sont réservés à cette démo. Aucun DROP/TRUNCATE.
USE cbe;
SET NAMES utf8mb4;

START TRANSACTION;

INSERT INTO entreprise (id, nom, secteur, taille, pays, adresse, created_at, updated_at)
VALUES (91001, 'Atlas Conseil Digital', 'Conseil et transformation numérique', '11-50', 'MA', 'Casablanca, Maroc', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
ON DUPLICATE KEY UPDATE nom=VALUES(nom), secteur=VALUES(secteur), taille=VALUES(taille), pays=VALUES(pays), adresse=VALUES(adresse), created_at=CURRENT_TIMESTAMP, updated_at=CURRENT_TIMESTAMP;

-- Mot de passe de démonstration pour ces quatre comptes : DemoCBE2026!
INSERT INTO utilisateur (id, entreprise_id, email, mot_de_passe_hash, nom, prenom, telephone, role, profil, actif, must_change_password, session_version, raison_sociale, created_by, created_at, updated_at, notification_etape, notification_message, notification_reunion, notification_tache, notification_demande)
VALUES
(91011,91001,'admin@atlas-demo.ma','$2a$10$QC5djhVt6.L96jH6k0RaGums1.Spell2sb61nuhFmyGL2ThSOTav6','El Mansouri','Salma','+212600000101','ENTREPRISE','ADMIN',1,0,0,NULL,NULL,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP,1,1,1,1,1),
(91012,91001,'manager@atlas-demo.ma','$2a$10$QC5djhVt6.L96jH6k0RaGums1.Spell2sb61nuhFmyGL2ThSOTav6','Bennani','Youssef','+212600000102','ENTREPRISE','MANAGER',1,0,0,NULL,91011,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP,1,1,1,1,1),
(91013,91001,'client@atlas-demo.ma','$2a$10$QC5djhVt6.L96jH6k0RaGums1.Spell2sb61nuhFmyGL2ThSOTav6','Alaoui','Imane','+212600000103','CLIENT',NULL,1,0,0,'Riad Santé',91011,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP,1,1,1,1,1),
(91014,91001,'partenaire@atlas-demo.ma','$2a$10$QC5djhVt6.L96jH6k0RaGums1.Spell2sb61nuhFmyGL2ThSOTav6','Tazi','Karim','+212600000104','PARTENAIRE',NULL,1,0,0,'Pixel Nord Studio',91011,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP,1,1,1,1,1)
ON DUPLICATE KEY UPDATE entreprise_id=VALUES(entreprise_id), mot_de_passe_hash=VALUES(mot_de_passe_hash), nom=VALUES(nom), prenom=VALUES(prenom), role=VALUES(role), profil=VALUES(profil), actif=1, must_change_password=0, created_at=CURRENT_TIMESTAMP, updated_at=CURRENT_TIMESTAMP, notification_etape=1, notification_message=1, notification_reunion=1, notification_tache=1, notification_demande=1;

INSERT INTO workflow_modele (id, entreprise_id, nom, description, etapes, created_at, updated_at)
VALUES (91031,91001,'Lancement digital en 3 étapes','Cadrage, réalisation puis validation client.','[{"ordre":1,"nom":"Cadrage","role_autorise":"ENTREPRISE","actions_possibles":["APPROUVER","MODIFIER"]},{"ordre":2,"nom":"Réalisation","role_autorise":"PARTENAIRE","actions_possibles":["APPROUVER","MODIFIER"]},{"ordre":3,"nom":"Validation client","role_autorise":"CLIENT","actions_possibles":["APPROUVER","REJETER","MODIFIER"]}]',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)
ON DUPLICATE KEY UPDATE nom=VALUES(nom), description=VALUES(description), etapes=VALUES(etapes), created_at=CURRENT_TIMESTAMP, updated_at=CURRENT_TIMESTAMP;

INSERT INTO projet (id, entreprise_id, manager_id, client_id, modele_id, nom, code, description, statut, date_debut, date_fin, created_by, created_at, updated_at)
VALUES (91021,91001,91012,91013,91031,'Portail de réservation Riad Santé','DEMO-2026-01','Concevoir un portail responsive de prise de rendez-vous, avec confirmation par email et tableau de suivi pour le personnel. Scénario : le client exprime son besoin, le manager organise le travail avec le studio partenaire, puis le client valide le prototype.','ACTIF',CURRENT_DATE - INTERVAL 12 DAY,CURRENT_DATE + INTERVAL 30 DAY,91011,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)
ON DUPLICATE KEY UPDATE nom=VALUES(nom), description=VALUES(description), statut='ACTIF', created_at=CURRENT_TIMESTAMP, updated_at=CURRENT_TIMESTAMP;
INSERT IGNORE INTO projet_manager (projet_id, manager_id) VALUES (91021,91012);

INSERT INTO volet (id, projet_id, type, partenaire_id, partenaire_actif_id, statut, created_at, updated_at)
VALUES (91041,91021,'CLIENT',NULL,NULL,'ACTIF',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP),(91042,91021,'PARTENAIRE',91014,91014,'ACTIF',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)
ON DUPLICATE KEY UPDATE statut='ACTIF', partenaire_actif_id=VALUES(partenaire_actif_id), created_at=CURRENT_TIMESTAMP, updated_at=CURRENT_TIMESTAMP;

INSERT INTO workflow_instance (id, volet_id, modele_id, nom, statut, active_volet_id, created_by, created_at, updated_at)
VALUES (91051,91041,91031,'Parcours client — Portail Riad Santé','ACTIF',91041,91011,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP),(91052,91042,91031,'Parcours partenaire — Portail Riad Santé','ACTIF',91042,91011,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)
ON DUPLICATE KEY UPDATE nom=VALUES(nom), statut='ACTIF', active_volet_id=VALUES(active_volet_id), created_at=CURRENT_TIMESTAMP, updated_at=CURRENT_TIMESTAMP;

INSERT INTO workflow_etape (id, workflow_instance_id, volet_id, ordre, nom, description, role_autorise, conditions_passage, actions_possibles, statut, decision_action, decision_par, decision_at, decision_commentaire, created_at, updated_at)
VALUES
(91061,91051,91041,1,'Cadrage du besoin','Confirmer les parcours patient et les informations nécessaires à une réservation.','ENTREPRISE','Le besoin et le périmètre sont confirmés.','APPROUVER,MODIFIER','VALIDEE','APPROUVER',91012,CURRENT_TIMESTAMP - INTERVAL 8 DAY,'Périmètre validé avec le client.',CURRENT_TIMESTAMP - INTERVAL 8 DAY,CURRENT_TIMESTAMP),
(91062,91051,91041,2,'Validation du prototype','Le client vérifie les écrans d’accueil, de réservation et de confirmation.','CLIENT','Le prototype couvre les trois écrans convenus.','APPROUVER,REJETER,MODIFIER','EN_ATTENTE_VALIDATION',NULL,NULL,NULL,NULL,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP),
(91063,91052,91042,1,'Maquette des écrans','Préparer une première proposition visuelle du portail.','PARTENAIRE','Respecter la charte sobre et accessible de Riad Santé.','APPROUVER,MODIFIER','EN_COURS',NULL,NULL,NULL,NULL,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)
ON DUPLICATE KEY UPDATE nom=VALUES(nom), description=VALUES(description), statut=VALUES(statut), created_at=CURRENT_TIMESTAMP, updated_at=CURRENT_TIMESTAMP;

INSERT INTO demande_projet (id, entreprise_id, client_id, titre, description, besoin, echeance_souhaitee, statut, type, projet_id, projet_cree_id, commentaire, created_at, updated_at)
VALUES (91071,91001,91013,'Ajouter un rappel SMS aux rendez-vous','Étudier l’envoi automatique d’un rappel la veille du rendez-vous afin de réduire les absences.','Évolution',CURRENT_DATE + INTERVAL 45 DAY,'EN_ATTENTE','EVOLUTION',91021,NULL,'Demande reçue pendant le cadrage; à estimer avec le client.',CURRENT_TIMESTAMP - INTERVAL 2 DAY,CURRENT_TIMESTAMP)
ON DUPLICATE KEY UPDATE titre=VALUES(titre), description=VALUES(description), statut=VALUES(statut), projet_id=VALUES(projet_id), created_at=CURRENT_TIMESTAMP, updated_at=CURRENT_TIMESTAMP;

INSERT INTO tache (id, projet_id, volet_id, titre, description, statut, priorite, date_echeance, auteur_id, responsable_id, created_at, updated_at)
VALUES
(91081,91021,91041,'Confirmer les champs du formulaire','Valider avec Imane les informations demandées au patient.','TERMINEE','NORMALE',CURRENT_DATE - INTERVAL 5 DAY,91012,91012,CURRENT_TIMESTAMP - INTERVAL 9 DAY,CURRENT_TIMESTAMP - INTERVAL 5 DAY),
(91082,91021,91042,'Préparer la maquette du parcours','Créer les écrans accueil, choix du créneau et confirmation.','EN_COURS','HAUTE',CURRENT_DATE + INTERVAL 3 DAY,91012,91014,CURRENT_TIMESTAMP - INTERVAL 3 DAY,CURRENT_TIMESTAMP),
(91083,91021,91041,'Relire le prototype','Vérifier le parcours et transmettre les ajustements au studio.','A_FAIRE','NORMALE',CURRENT_DATE + INTERVAL 7 DAY,91012,91013,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)
ON DUPLICATE KEY UPDATE titre=VALUES(titre), description=VALUES(description), statut=VALUES(statut), priorite=VALUES(priorite), responsable_id=VALUES(responsable_id), created_at=CURRENT_TIMESTAMP, updated_at=CURRENT_TIMESTAMP;

INSERT INTO message (id, volet_id, tache_id, auteur_id, contenu, created_at)
VALUES
(91091,91041,NULL,91013,'Bonjour, nous souhaitons que le formulaire reste très simple pour les patients. Le numéro de téléphone doit être obligatoire.',CURRENT_TIMESTAMP - INTERVAL 4 DAY),
(91092,91041,NULL,91012,'Bien reçu. Nous avons retenu nom, téléphone, spécialité et créneau souhaité. Le studio prépare le prototype cette semaine.',CURRENT_TIMESTAMP - INTERVAL 3 DAY),
(91093,91042,91082,91014,'Je prépare les trois écrans et vous partage la première maquette avant la réunion de suivi.',CURRENT_TIMESTAMP - INTERVAL 1 DAY)
ON DUPLICATE KEY UPDATE contenu=VALUES(contenu);

INSERT INTO reunion (id, projet_id, volet_id, titre, description, date_debut, date_fin, time_zone, statut, type, lien_visio, auteur_id, created_at, updated_at)
VALUES (91101,91021,91041,'Revue du prototype — Riad Santé','Présenter le parcours de réservation et recueillir la validation du client.',TIMESTAMP(DATE_ADD(CURRENT_DATE, INTERVAL 2 DAY),'10:00:00'),TIMESTAMP(DATE_ADD(CURRENT_DATE, INTERVAL 2 DAY),'11:00:00'),'Africa/Casablanca','PLANIFIEE','EN_LIGNE','https://meet.google.com/demo-riad-sante',91012,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)
ON DUPLICATE KEY UPDATE titre=VALUES(titre), date_debut=VALUES(date_debut), date_fin=VALUES(date_fin), statut='PLANIFIEE', created_at=CURRENT_TIMESTAMP, updated_at=CURRENT_TIMESTAMP;
INSERT INTO reunion_participant (reunion_id, utilisateur_id, reponse, rappel_notification_envoye, rappel_email_envoye)
VALUES (91101,91012,'ACCEPTE',0,0),(91101,91013,'EN_ATTENTE',0,0),(91101,91014,'ACCEPTE',0,0)
ON DUPLICATE KEY UPDATE reponse=VALUES(reponse);

COMMIT;

-- Contrôle rapide après import
SELECT 'entreprise' AS table_name, COUNT(*) AS demo_rows FROM entreprise WHERE id=91001
UNION ALL SELECT 'utilisateur', COUNT(*) FROM utilisateur WHERE id BETWEEN 91011 AND 91014
UNION ALL SELECT 'projet', COUNT(*) FROM projet WHERE id=91021
UNION ALL SELECT 'taches', COUNT(*) FROM tache WHERE id BETWEEN 91081 AND 91083;
