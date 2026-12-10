# CBE : Company Business Exchange

CBE est une application web qui organise les échanges entre une entreprise, ses clients et ses partenaires autour de projets.

## Prérequis

- Java 17 et Maven.
- Node.js et npm.
- MySQL.

## Démarrer l’application

Créer une base MySQL vide nommée `cbe`. Le backend applique les changements de schéma au démarrage avec Hibernate. Les paramètres par défaut de connexion à MySQL (`root`, sans mot de passe) sont prévus pour le développement local; configurez `SPRING_DATASOURCE_URL`, `SPRING_DATASOURCE_USERNAME` et `SPRING_DATASOURCE_PASSWORD` si nécessaire.

Dans un premier terminal, depuis la racine du dépôt, démarrer le backend :

```powershell
cd backend
mvn spring-boot:run
```

Dans un second terminal, démarrer le frontend :

```powershell
cd frontend
npm ci
npm run dev
```

Le backend est disponible sur `http://localhost:8083` et le frontend sur l’adresse affichée par Vite, normalement `http://localhost:5173`.

Les paramètres facultatifs du courriel et du webhook sont décrits dans [`.env.example`](.env.example). Ne placez pas de vrais secrets dans un fichier versionné.

## Tests E2E

Les tests Playwright dans `frontend/e2e/` couvrent actuellement les parcours de connexion et d’inscription. Ils utilisent le navigateur pour vérifier l’interface et les échanges avec l’API.

Avant de les lancer, démarrer MySQL et le backend avec le profil `e2e`, et utiliser une base de test avec les comptes de connexion E2E requis. Les scénarios d’inscription suppriment après chaque test le compte et l’entreprise qu’ils ont créés. Le nettoyage exige le jeton local `CBE_E2E_CLEANUP_TOKEN` et ne cible que les adresses générées en `@cbe-e2e.test`.

Dans `backend/.env` ou le `.env` à la racine, définir `CBE_E2E_CLEANUP_TOKEN` avec un secret local. Démarrer ensuite le backend dans PowerShell :

```powershell
cd backend
$env:SPRING_PROFILES_ACTIVE = "e2e"
mvn spring-boot:run
```

Recopier la même valeur de `CBE_E2E_CLEANUP_TOKEN` dans `frontend/.env.e2e.local`, avec `CBE_E2E_PASSWORD`. Ces fichiers locaux sont ignorés par Git; ne mettez pas leurs valeurs dans le dépôt.

Depuis `frontend/`, installer Chromium puis lancer la suite :

```powershell
npx playwright install chromium
npx playwright test --project=chromium
```

Le fichier `.env.e2e.local` de `frontend/` doit définir `CBE_E2E_PASSWORD` et `CBE_E2E_CLEANUP_TOKEN`. Il est local et ne doit pas être ajouté au dépôt. Pour le détail de la couverture et l’utilisation des agents Playwright MCP, voir le [README frontend](frontend/README.md).
