import { test, expect } from '../fixtures/e2e-test';
import { LoginPage } from '../pages/LoginPage';
import { RegisterPage } from '../pages/RegisterPage';

// spec: specs/connexion-inscription-cbe.plan.md
// seed: e2e/seed.spec.ts

test.describe('Inscription CBE', () => {
  test('Refuser une adresse déjà utilisée', async ({ page, trackRegistrationForCleanup }) => {
    const password = process.env.CBE_E2E_PASSWORD;
    if (!password) {
      throw new Error('CBE_E2E_PASSWORD must be set to run this test.');
    }

    const runId = Date.now();
    const email = `test-${runId}@cbe-e2e.test`;
    trackRegistrationForCleanup(email);
    const duplicatePassword = `mot-de-passe-different-${runId}`;
    const loginPage = new LoginPage(page);
    const registerPage = new RegisterPage(page);

    // 1. Créer un premier compte fictif avec l’adresse unique de ce scénario.
    await loginPage.goto();
    await expect(loginPage.heading).toBeVisible();
    await loginPage.openRegistration();
    await expect(registerPage.companyHeading).toBeVisible();
    await registerPage.fillCompanyDetails(`Entreprise E2E première ${runId}`, 'Services & conseil');
    await expect(registerPage.companyAddress).toHaveValue('');
    await registerPage.continueToAdministratorStep();
    await expect(registerPage.administratorHeading).toBeVisible();
    await registerPage.fillAdministratorDetails('Premier', 'Compte E2E', email, password);
    const firstRegistrationResponsePromise = page.waitForResponse(
      (response) => response.url().includes('/auth/register') && response.request().method() === 'POST',
    );
    await registerPage.submit();

    const firstRegistrationResponse = await firstRegistrationResponsePromise;
    expect(firstRegistrationResponse.ok()).toBe(true);
    await expect(page).toHaveURL(/\/login$/);
    await expect(loginPage.heading).toBeVisible();

    // 2. Depuis le formulaire de connexion, tenter une seconde inscription avec des données différentes et la même adresse.
    await loginPage.openRegistration();
    await expect(registerPage.companyHeading).toBeVisible();
    await registerPage.fillCompanyDetails(`Entreprise E2E seconde ${runId}`, 'Informatique & Télécoms');
    await expect(registerPage.companyAddress).toHaveValue('');
    await registerPage.continueToAdministratorStep();
    await expect(registerPage.administratorHeading).toBeVisible();
    await registerPage.fillAdministratorDetails('Second', 'Compte différent', email, duplicatePassword);
    await registerPage.submit();

    // L’impact en base du rejet de la seconde inscription n’est pas vérifié dans le plan.
    await expect(registerPage.errorAlert).toHaveText('Cet email est déjà utilisé par un autre compte.');
    await expect(page).toHaveURL(/\/register$/);
    await expect(registerPage.administratorHeading).toBeVisible();
  });
});
