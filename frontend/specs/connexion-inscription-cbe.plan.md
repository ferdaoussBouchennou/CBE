# Plan de test — Connexion et inscription CBE

## Application Overview

Périmètre limité à la connexion et à l'inscription CBE, disponibles sur `/login` et `/register` à `http://127.0.0.1:5173`; le backend de développement/test doit être disponible. Les comptes existants et leurs rôles sont définis dans `e2e/data/test-users.js`.

### Prérequis communs
- Chaque scénario démarre dans un contexte navigateur isolé, déconnecté, avec stockage local et cookies de session nettoyés. `e2e/seed.spec.ts` ne fait que naviguer vers `/login`; il ne nettoie pas la session.
- Pour les connexions aux comptes existants, prendre l'adresse correspondant au rôle dans `e2e/data/test-users.js` et utiliser uniquement `process.env.CBE_E2E_PASSWORD`. Ne pas passer par l'inscription pour créer un compte de connexion.
- Toute connexion réussie écrit en base : mise à jour de la dernière connexion et du journal d'audit.
- Toute inscription génère à l'exécution une adresse au format `test-${Date.now()}@cbe-e2e.test`. Dans le scénario de doublon, générer l'adresse une fois, créer le premier compte, puis la réutiliser seulement pour la seconde tentative du même scénario. Ne pas employer `cbe-demo.test` pour une inscription.
- Après chaque scénario d'inscription, le fixture `e2e/fixtures/e2e-test.ts` appelle l'endpoint de nettoyage réservé au profil backend `e2e`. Il supprime uniquement le compte de rôle administrateur et l'entreprise associés à l'adresse générée par ce scénario, ainsi que leurs événements d'audit.

### Résultats attendus à confirmer dans le navigateur
Les routes sont définies par `test-users.js` et le routage de `App.jsx`; les libellés sont définis dans les composants des espaces. Les scénarios 1.4 à 1.7 doivent encore confirmer ces résultats dans le navigateur :
- admin : `/admin`, texte « ESPACE ENTREPRISE ».
- manager : `/manager`, libellé affiché « ESPACE ENTREPRISE ».
- client : `/client`, texte « ESPACE CLIENT ».
- partenaire : `/partenaire`, texte « ESPACE PARTENAIRE ».
- Dans chacun de ces quatre cas, `localStorage` contient les clés `token` et `user` après connexion.

### Comportements observés dans cette exploration
- La validation du formulaire de connexion bloque les champs vides et les emails mal formés. Une adresse inexistante et un mot de passe faux pour le compte admin de test affichent `Identifiants invalides (email ou mot de passe incorrect).`
- Le bouton de visibilité du mot de passe de connexion et celui de l'étape administrateur d'inscription basculent entre affichage et masquage; leur libellé passe de « Afficher le mot de passe » à « Masquer le mot de passe ».
- « Retour à l’accueil » depuis `/login` et depuis l'étape entreprise et l'étape administrateur de `/register` mène à la page d'accueil publique.
- L'inscription se déroule en deux étapes. Le nom d'entreprise et le secteur sont requis; la taille et le pays ont une valeur par défaut et l'adresse est facultative. À l'étape administrateur, prénom, nom, email et mot de passe sont requis; le navigateur impose six caractères minimum au mot de passe.
- Une inscription fictive valide a affiché le formulaire de connexion. Une seconde inscription avec la même adresse a affiché l'alerte `Cet email est déjà utilisé par un autre compte.` et est restée à l'étape administrateur. La première création a écrit en base; l'absence d'effet en base lors du rejet du doublon n'a pas été vérifiée.

### Hypothèses non vérifiées
- Les résultats de connexion des scénarios 1.4 à 1.7 n'ont pas été observés dans cette session; leurs attentes concrètes ci-dessus sont celles fournies par l'utilisateur après une exploration précédente.
- L'impact en base des tentatives de connexion échouées et de la seconde soumission d'inscription rejetée n'a pas été vérifié.

## Test Scenarios

### 1. Connexion CBE

**Seed:** `e2e/seed.spec.ts`

#### 1.1. [P1] Valider les champs requis et le format email

**File:** `e2e/connexion-cbe/validation-formulaire-connexion.spec.ts`

**Prérequis:** contexte de navigateur isolé, session déconnectée et données de session nettoyées

**Steps:**
  1. Ouvrir /login.
    - expect: Le formulaire de connexion est affiché.
  2. Cliquer sur « Se connecter » sans renseigner les champs.
    - expect: La validation native empêche la soumission et le formulaire reste affiché.
  3. Saisir une adresse email mal formée et une valeur de mot de passe fictive, puis tenter de soumettre.
    - expect: Le champ email est invalide selon la validation native; aucune navigation vers un espace connecté n'a lieu.

#### 1.2. [P1] Vérifier les erreurs d’identifiants — impact en base non vérifié

**File:** `e2e/connexion-cbe/identifiants-invalides.spec.ts`

**Prérequis:** contexte déconnecté et backend disponible

**Steps:**
  1. Ouvrir /login. Utiliser une adresse inexistante au domaine cbe-e2e.test et une valeur de mot de passe fictive; soumettre.
    - expect: L'alerte « Identifiants invalides (email ou mot de passe incorrect). » est visible et la page de connexion reste affichée.
  2. Remplacer l'adresse par celle du compte admin référencé dans e2e/data/test-users.js, saisir un mot de passe incorrect (ne pas utiliser le vrai mot de passe), puis soumettre.
    - expect: La même alerte d'identifiants invalides est visible; aucune connexion n'est établie.

#### 1.3. [P1] Vérifier le retour à l’accueil et afficher/masquer le mot de passe

**File:** `e2e/connexion-cbe/retour-accueil-visibilite-mot-de-passe.spec.ts`

**Prérequis:** contexte de navigateur isolé, déconnecté et nettoyé

**Steps:**
  1. Ouvrir /login.
    - expect: Le formulaire de connexion est affiché.
  2. Saisir une valeur fictive dans le champ mot de passe et cliquer sur « Afficher le mot de passe ».
    - expect: La valeur est affichée et le contrôle devient « Masquer le mot de passe ».
  3. Cliquer sur « Masquer le mot de passe », puis sur « ← Retour à l’accueil ».
    - expect: La valeur est masquée et la page d'accueil publique est affichée.

#### 1.4. [P0] Connexion au compte admin existant — écrit en base

**File:** `e2e/connexion-cbe/connexion-admin-compte-existant.spec.ts`

**Prérequis:** contexte propre et déconnecté, backend disponible

**Steps:**
  1. Ouvrir /login. Utiliser l'adresse du compte de rôle admin depuis e2e/data/test-users.js et process.env.CBE_E2E_PASSWORD; ne pas créer de compte par inscription.
    - expect: L’URL est /admin et le texte « ESPACE ENTREPRISE » est affiché; localStorage contient les clés token et user.

#### 1.5. [P0] Connexion au compte manager existant — écrit en base

**File:** `e2e/connexion-cbe/connexion-manager-compte-existant.spec.ts`

**Prérequis:** contexte propre et déconnecté, backend disponible

**Steps:**
  1. Ouvrir /login. Utiliser l'adresse du compte de rôle manager depuis e2e/data/test-users.js et process.env.CBE_E2E_PASSWORD; ne pas créer de compte par inscription.
    - expect: L’URL est /manager et le libellé « ESPACE ENTREPRISE » est affiché; localStorage contient les clés token et user.

#### 1.6. [P0] Connexion au compte client existant — écrit en base

**File:** `e2e/connexion-cbe/connexion-client-compte-existant.spec.ts`

**Prérequis:** contexte propre et déconnecté, backend disponible

**Steps:**
  1. Ouvrir /login. Utiliser l'adresse du compte de rôle client depuis e2e/data/test-users.js et process.env.CBE_E2E_PASSWORD; ne pas créer de compte par inscription.
    - expect: L’URL est /client et le texte « ESPACE CLIENT » est affiché; localStorage contient les clés token et user.

#### 1.7. [P0] Connexion au compte partenaire existant — écrit en base

**File:** `e2e/connexion-cbe/connexion-partenaire-compte-existant.spec.ts`

**Prérequis:** contexte propre et déconnecté, backend disponible

**Steps:**
  1. Ouvrir /login. Utiliser l'adresse du compte de rôle partenaire depuis e2e/data/test-users.js et process.env.CBE_E2E_PASSWORD; ne pas créer de compte par inscription.
    - expect: L’URL est /partenaire et le texte « ESPACE PARTENAIRE » est affiché; localStorage contient les clés token et user.

#### 1.8. [P1] Conserver la session après rechargement — écrit en base

**File:** `e2e/connexion-cbe/persistance-session-apres-rechargement.spec.ts`

**Prérequis:** Contexte navigateur isolé et déconnecté; backend disponible; compte admin préexistant dans `e2e/data/test-users.js`; mot de passe fourni par `process.env.CBE_E2E_PASSWORD`.

**Steps:**
  1. Ouvrir `/login` et se connecter avec le compte admin existant.
    - expect: L'URL est `/admin` et l'espace entreprise est affiché.
  2. Recharger la page.
    - expect: L'URL reste `/admin` et l'espace entreprise reste affiché après le rechargement.

#### 1.9. [P1] Se déconnecter d'une session active — écrit en base

**File:** `e2e/connexion-cbe/deconnexion.spec.ts`

**Prérequis:** Contexte navigateur isolé et déconnecté; backend disponible; compte admin préexistant dans `e2e/data/test-users.js`; mot de passe fourni par `process.env.CBE_E2E_PASSWORD`.

**Steps:**
  1. Ouvrir `/login` et se connecter avec le compte admin existant.
    - expect: L'URL est `/admin` et l'espace entreprise est affiché.
  2. Cliquer sur « Déconnexion ».
    - expect: La page d'accueil publique s'affiche et la session est fermée.
### 2. Inscription CBE

**Seed:** `e2e/seed.spec.ts`

#### 2.1. [P1] Vérifier les validations des étapes entreprise et administrateur — aucun envoi au backend si la validation navigateur bloque

**File:** `e2e/inscription-cbe/validation-etapes-inscription.spec.ts`

**Prérequis:** contexte de navigateur isolé, déconnecté et nettoyé

**Steps:**
  1. Ouvrir /register et soumettre l'étape entreprise sans remplir de champs.
    - expect: La validation native bloque l'avancement et l'étape entreprise reste affichée.
  2. Renseigner un nom d'entreprise fictif, choisir un secteur, puis continuer en laissant l'adresse facultative vide.
    - expect: L'étape « Créez votre compte administrateur » s'affiche.
  3. Saisir prénom et nom fictifs, un email mal formé et un mot de passe de cinq caractères; tenter de créer l'espace.
    - expect: Le navigateur invalide le format de l'email et la longueur du mot de passe (six caractères minimum); l'étape administrateur reste affichée.

#### 2.2. [P1] Vérifier le retour à l’accueil et afficher/masquer le mot de passe

**File:** `e2e/inscription-cbe/retour-accueil-visibilite-mot-de-passe.spec.ts`

**Prérequis:** contexte déconnecté et nettoyé

**Steps:**
  1. Ouvrir /register, renseigner un nom d'entreprise fictif et un secteur, puis continuer sans soumettre l'inscription.
    - expect: L'étape administrateur s'affiche.
  2. Saisir une valeur fictive dans le champ mot de passe et cliquer sur « Afficher le mot de passe ».
    - expect: Le champ passe en affichage texte et le contrôle devient « Masquer le mot de passe ».
  3. Cliquer sur « Masquer le mot de passe », puis sur « ← Retour à l’accueil ».
    - expect: Le champ repasse en mot de passe masqué et la page d'accueil publique s'affiche.

#### 2.3. [P0] Créer un compte d’entreprise et observer la destination — écrit en base

**File:** `e2e/inscription-cbe/creation-compte-redirection-login.spec.ts`

**Prérequis:** contexte propre et déconnecté, backend disponible

**Steps:**
  1. Ouvrir /register. Générer pour cette exécution une adresse test-${Date.now()}@cbe-e2e.test; utiliser une entreprise et des renseignements d'administrateur fictifs, ainsi que process.env.CBE_E2E_PASSWORD.
    - expect: Le formulaire présente l'étape entreprise avec les champs Nom de l’entreprise et Secteur d’activité.
  2. Renseigner le nom d'entreprise fictif et un secteur, laisser l'adresse d'entreprise facultative vide, puis continuer.
    - expect: L'étape « Créez votre compte administrateur » s'affiche.
  3. Renseigner prénom, nom, l'adresse unique générée et process.env.CBE_E2E_PASSWORD, puis cliquer sur « Créer mon espace > ».
    - expect: La création réussit et le formulaire de connexion apparaît; aucun écran de changement ou de validation de mot de passe n'est affiché dans le parcours observé.

#### 2.4. [P1] Refuser une adresse déjà utilisée — écrit en base; impact du rejet non vérifié

**File:** `e2e/inscription-cbe/inscription-email-deja-utilise.spec.ts`

**Prérequis:** contexte déconnecté et backend disponible

**Steps:**
  1. Générer une seule adresse `test-${Date.now()}@cbe-e2e.test` pour ce scénario. Créer d'abord un compte fictif avec cette adresse; cette première inscription écrit en base et le compte n'est pas supprimé.
    - expect: La première création redirige vers le formulaire de connexion.
  2. Depuis le formulaire de connexion, ouvrir de nouveau l'inscription. Remplir les champs entreprise et administrateur avec des données fictives différentes, en réutilisant uniquement dans ce scénario l'adresse créée à l'étape précédente, puis soumettre.
    - expect: L'alerte « Cet email est déjà utilisé par un autre compte. » apparaît et l'étape administrateur reste affichée.
