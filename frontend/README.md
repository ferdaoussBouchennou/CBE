# Utiliser Playwright MCP dans CBE

Ce guide explique comment utiliser les agents Playwright MCP du projet pour explorer CBE, préparer un plan de test, générer un test Playwright puis diagnostiquer un échec.

## 1. Préparer le projet

Ouvrir le dossier `frontend/` comme workspace VS Code. Les agents du projet sont dans `.github/agents/` et la configuration MCP locale est dans `.vscode/mcp.json`.

Installer les dépendances et le navigateur depuis `frontend/` :

```powershell
npm ci
npx playwright install chromium
```

Pour explorer les parcours, démarrer aussi le backend et le frontend comme indiqué dans le [README racine](../README.md). Playwright démarre Vite automatiquement lors de l’exécution des tests, mais l’exploration MCP nécessite que l’application soit accessible dans le navigateur.

Les scénarios de connexion nécessitent les comptes déjà présents en base et le mot de passe local `CBE_E2E_PASSWORD`. Le mettre dans `frontend/.env.e2e.local`, jamais dans un prompt, un test ou un fichier versionné. Utiliser une base de développement/test.

## 2. Vérifier la configuration MCP

Le serveur utilisé par ce projet est **Playwright Test MCP**. Dans VS Code, le fichier `.vscode/mcp.json` du workspace `frontend/` doit contenir :

```json
{
  "servers": {
    "playwright-test": {
      "type": "stdio",
      "command": "npx",
      "args": ["playwright", "run-test-mcp-server"]
    }
  },
  "inputs": []
}
```

Ce fichier est actuellement ignoré par Git. Après un clone, le créer localement si nécessaire, puis démarrer le serveur `playwright-test` dans l’interface MCP de VS Code. Le serveur fournit les outils navigateur et test aux agents.

## 3. Utiliser les trois agents

Dans Copilot Chat, passer en mode Agent et choisir l’agent voulu dans le sélecteur.

### Planner : explorer et planifier

Le Planner observe l’application dans le navigateur MCP et enregistre un plan dans `specs/`. Il ne génère pas les fichiers de test.

Exemple de demande :

```text
Explore le parcours de connexion de CBE dans le navigateur avec e2e/seed.spec.ts
comme référence de navigation. Observe l’application, distingue les faits vus
des points non vérifiés et enregistre le plan dans specs/connexion.plan.md.
N’effectue aucune action qui crée ou supprime des données.
```

Relire le plan produit avant de demander la génération : le Generator s’appuie sur ses étapes et ses résultats attendus.

### Generator : créer un test depuis le plan

Demander la génération d’un scénario précis du plan et indiquer le chemin `.spec.ts` attendu. Pour garder le style du projet, préciser d’utiliser les Page Objects existants dans `e2e/pages/`, de laisser les assertions `expect` dans le test et de ne modifier aucun autre scénario.

Exemple de demande :

```text
Génère uniquement le scénario « Valider les champs requis » du plan
specs/connexion.plan.md dans e2e/connexion-cbe/validation-formulaire-connexion.spec.ts.
Utilise LoginPage dans e2e/pages/LoginPage.ts. Garde les expect dans le test
et ne modifie aucun autre fichier.
```

Après génération, relire le code, ses locators, ses données et ses effets possibles sur la base.

### Healer : analyser un échec

Lancer d’abord le test concerné. Si le test échoue, demander au Healer d’examiner l’erreur, le navigateur et le réseau avec MCP. Lui demander d’expliquer la cause avant toute correction et de limiter une éventuelle modification au test concerné, sauf demande explicite différente.

## 4. Exécuter le test généré

Depuis `frontend/`, Playwright Test exécute les fichiers créés par le Generator, indépendamment de MCP :

```powershell
npx playwright test e2e/connexion-cbe/validation-formulaire-connexion.spec.ts --project=chromium
```

Pour lancer tous les tests Chromium :

```powershell
npx playwright test --project=chromium
```

MCP sert aux agents pour interagir avec le navigateur et le runner ; les tests restent des fichiers Playwright normaux.

## À savoir dans ce projet

- Les Page Objects sont dans `e2e/pages/`, notamment `LoginPage.ts` et `RegisterPage.ts`.
- `e2e/seed.spec.ts` est actuellement un test ordinaire qui ouvre `/login`; il ne prépare pas la base et ne nettoie pas la session.
- Le Planner explore le navigateur, le Generator écrit un scénario depuis le plan et le Healer aide à diagnostiquer les échecs. Il faut relire leurs résultats avant de les garder.
