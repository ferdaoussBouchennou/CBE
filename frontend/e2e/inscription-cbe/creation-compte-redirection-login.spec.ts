import { test, expect } from '../fixtures/e2e-test';
import { LoginPage } from '../pages/LoginPage';
import { RegisterPage } from '../pages/RegisterPage';
import { WorkspacePage } from '../pages/WorkspacePage';

// spec: specs/connexion-inscription-cbe.plan.md
// seed: e2e/seed.spec.ts

test.describe('Inscription CBE', () => {
  test('Créer un compte d’entreprise et observer la destination', async ({ page, trackRegistrationForCleanup }) => {
    const password = process.env.CBE_E2E_PASSWORD;
    if (!password) {
      throw new Error('CBE_E2E_PASSWORD must be set to run this test.');
    }

    const runId = Date.now();
    const email = `test-${runId}@cbe-e2e.test`;
    const companyName = `Entreprise E2E ${runId}`;
    trackRegistrationForCleanup(email);
    const registerPage = new RegisterPage(page);
    const workspacePage = new WorkspacePage(page);

    // 1. Ouvrir /register et vérifier les champs de l’étape entreprise.
    await registerPage.goto();
    await expect(registerPage.companyHeading).toBeVisible();
    await expect(registerPage.companyName).toBeVisible();
    await expect(registerPage.sector).toBeVisible();

    // 2. Renseigner une entreprise fictive, choisir un secteur et laisser l’adresse facultative vide.
    await registerPage.fillCompanyDetails(companyName, 'Services & conseil');
    await expect(registerPage.companyAddress).toHaveValue('');
    await registerPage.continueToAdministratorStep();
    await expect(registerPage.administratorHeading).toBeVisible();

    // 3. Créer le compte avec une adresse unique .test et le mot de passe de l’environnement.
    await registerPage.fillAdministratorDetails('E2E', 'Compte test', email, password);

    const registrationResponsePromise = page.waitForResponse(
      (response) => response.url().includes('/auth/register') && response.request().method() === 'POST',
    );
    await registerPage.submit();
    const registrationResponse = await registrationResponsePromise;
    expect(registrationResponse.ok()).toBe(true);

    // La création réussie doit afficher le formulaire de connexion, sans écran de changement de mot de passe.
    await expect(page).toHaveURL(/\/login$/);
    const loginPage = new LoginPage(page);
    await expect(loginPage.heading).toBeVisible();
    await expect(loginPage.email).toBeVisible();
    await expect(loginPage.password).toBeVisible();

    // 4. Se connecter avec le compte créé pour vérifier qu’il est utilisable.
    await loginPage.fillCredentials(email, password);
    await loginPage.submit();
    await expect(page).toHaveURL(/\/admin$/);
    await expect(workspacePage.label('ESPACE ENTREPRISE')).toBeVisible();

    const storageState = await page.context().storageState();
    const localStorageKeys = storageState.origins.flatMap((origin) =>
      origin.localStorage.map((item) => item.name),
    );
    expect(localStorageKeys).toEqual(expect.arrayContaining(['token', 'user']));
  });
});
