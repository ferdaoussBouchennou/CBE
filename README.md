# CBE — Company Business Exchange

CBE est une application web qui organise les échanges entre une entreprise, ses clients et ses partenaires autour de projets. Elle centralise le suivi du projet, les responsabilités de chacun et les éléments partagés tout au long de son cycle de vie.

## Fonctionnalités

- **Espaces par rôle** : vues adaptées aux administrateurs, managers, clients et partenaires, avec accès aux projets qui les concernent.
- **Gestion des relations** : gestion des clients, managers et partenaires, et affectation des responsables à un projet.
- **Projets et volets partenaires** : suivi du statut d’un projet, de ses volets et de leur avancement. Les volets clôturés restent consultables pour préserver leur historique.
- **Workflows** : création et application de modèles, organisation des étapes et suivi des décisions associées.
- **Tâches** : création et suivi des tâches, transitions entre responsables et pièces jointes.
- **Réunions** : planification, réponses des participants, comptes rendus et fichiers associés.
- **Messages et documents** : échanges liés aux projets et dépôt/téléchargement de documents.
- **Livrables et clôture** : soumission et décision sur les livrables, vérification de l’état de clôture et consultation du dossier de clôture.
- **Historique et audit** : journal des actions du projet et historique global consultable, avec export d’audit.
- **Recherche, notifications et tableaux de bord** : accès aux informations transverses, notifications et indicateurs de suivi.

## Architecture

Le dépôt contient deux applications :

- `frontend/` : interface React 19, JavaScript et CSS, servie en développement par Vite.
- `backend/` : API REST Spring Boot 4, Java 17, Spring Web MVC, Spring Data JPA, Spring Security et validation.

La base de données prévue pour l’exécution est MySQL. Les tests backend utilisent H2 et MockMvc. L’API OpenAPI/Swagger est configurée par Springdoc.

## Prérequis

- Java 17 ou supérieur et Maven (ou le wrapper Maven si présent dans `backend/`).
- Node.js et npm.
- MySQL disponible localement ou sur un serveur accessible.

## Configuration du backend

Par défaut, le backend écoute sur `http://localhost:8083` et se connecte à une base `cbe` sur MySQL local, avec l’utilisateur `root` et sans mot de passe. Créez la base avant le premier démarrage, ou adaptez les paramètres de connexion.

Le backend charge facultativement les fichiers `.env` à la racine du dépôt et dans `backend/`, au format propriétés Java (`CLE=valeur`). Paramètres pris en charge :

| Variable | Valeur par défaut | Utilité |
| --- | --- | --- |
| `SPRING_DATASOURCE_URL` | `jdbc:mysql://localhost:3306/cbe` | URL JDBC de la base |
| `SPRING_DATASOURCE_USERNAME` | `root` | Utilisateur MySQL |
| `SPRING_DATASOURCE_PASSWORD` | vide | Mot de passe MySQL |
| `MAIL_HOST` | `smtp.gmail.com` | Serveur SMTP |
| `MAIL_PORT` | `587` | Port SMTP |
| `MAIL_USERNAME` / `MAIL_PASSWORD` | vides | Identifiants SMTP |
| `APP_FRONTEND_URL` | `http://localhost:5173` | Adresse du frontend |
| `APP_TIME_ZONE` | `Africa/Casablanca` | Fuseau horaire de l’application |
| `N8N_WEBHOOK_URL` | vide | URL facultative du webhook n8n |

> Les paramètres Spring peuvent être fournis sous forme de variables d’environnement, par exemple `SPRING_DATASOURCE_URL`. Ne placez pas de secrets réels dans un fichier versionné.

La configuration JPA utilise `ddl-auto: update` et l’affichage SQL est activé. Les fichiers téléversés sont enregistrés dans `uploads/documents` par défaut. La taille maximale configurée est de 50 Mo par fichier et par requête.

## Démarrer en développement

Dans un premier terminal, depuis `backend/` :

```bash
mvn spring-boot:run
```

Dans un second terminal, depuis `frontend/` :

```bash
npm install
npm run dev
```

Vite affiche l’adresse locale du frontend (par défaut `http://localhost:5173`). L’API est disponible à `http://localhost:8083`. L’interface Swagger est disponible à `http://localhost:8083/swagger-ui.html`.

## Vérifications

Depuis `frontend/` :

```bash
npm run build
```

Depuis `backend/` :

```bash
mvn clean test
```

## Préparer la démonstration

Le jeu de données prêt à importer se trouve dans [`database/demo_seed.sql`](database/demo_seed.sql). Il présente une entreprise marocaine, les quatre rôles, un projet de portail de réservation, une demande d’évolution, un workflow, des tâches, des messages et une réunion à venir. Les dates sont calculées à partir du jour d’import.

1. Démarrez MySQL et créez la base `cbe` si nécessaire.
2. Depuis la racine du dépôt, initialisez le schéma puis démarrez le backend une première fois pour appliquer les migrations :

   ```bash
   mysql -u root -p < cbe_schema.sql
   cd backend
   mvn spring-boot:run
   ```

3. Une fois le backend démarré et les migrations terminées, arrêtez-le puis, depuis la racine, importez les données :

   ```bash
   mysql -u root -p cbe < database/demo_seed.sql
   ```

4. Redémarrez le backend et connectez-vous depuis l’interface avec l’un des comptes ci-dessous. Le mot de passe de démonstration est `DemoCBE2026!` pour chacun.

| Rôle | Email |
| --- | --- |
| Administratrice | `admin@atlas-demo.ma` |
| Manager | `manager@atlas-demo.ma` |
| Cliente | `client@atlas-demo.ma` |
| Partenaire | `partenaire@atlas-demo.ma` |

**Scénario oral (3–5 min)** : la cliente Riad Santé demande un portail de rendez-vous. L’administratrice présente les indicateurs et les comptes. Le manager montre le projet actif et le cadrage déjà validé, puis l’échange client et la demande d’ajout de rappels SMS. Le partenaire consulte la maquette qui lui est assignée. Enfin, revenez au compte client pour montrer la validation du prototype en attente et la réunion de revue prévue dans deux jours.

Le script réserve les identifiants `91001` à `91111` à cette démo et ne supprime aucune donnée. Il peut être réimporté pour réinitialiser les éléments de démonstration.

## Principales routes API

Les routes sont préfixées par `/api`. Parmi les ressources principales :

| Domaine | Routes |
| --- | --- |
| Authentification et compte | `/auth`, `/users` |
| Clients, managers, partenaires | `/clients`, `/managers`, `/partners` |
| Projets et cycle de vie | `/projects`, `/projects/{id}/deliverables`, `/projects/{id}/closure` |
| Workflows et modèles | `/workflows`, `/workflow-modeles` |
| Réunions et messages | `/reunions`, `/messages` |
| Documents et tâches | `/documents`, `/taches` |
| Historique et notifications | `/historique`, `/notifications` |
| Recherche et indicateurs | `/recherche`, `/overview` |

La documentation OpenAPI est exposée sous `/v3/api-docs`. Les droits d’accès dépendent du rôle de l’utilisateur et de son association au projet.
