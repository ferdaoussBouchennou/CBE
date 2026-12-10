import { test, expect } from '@playwright/test';
import { testUsers } from '../data/test-users.js';
import { LoginPage } from '../pages/LoginPage';
import { WorkspacePage } from '../pages/WorkspacePage';

// spec: specs/connexion-inscription-cbe.plan.md
// seed: e2e/seed.spec.ts

test.describe('Connexion CBE', () => {
  test('Connexion au compte partenaire existant', async ({ page }) => {
    const partnerUser = testUsers.find((user) => user.role === 'partenaire');
    if (!partnerUser) {
      throw new Error('No partner test user is configured in e2e/data/test-users.js.');
    }

    const password = process.env.CBE_E2E_PASSWORD;
    if (!password) {
      throw new Error('CBE_E2E_PASSWORD must be set to run this test.');
    }

    const loginPage = new LoginPage(page);
    const workspacePage = new WorkspacePage(page);

    // 1. Ouvrir /login. Utiliser l’adresse du compte partenaire de test et le mot de passe de l’environnement.
    await loginPage.goto();
    await expect(loginPage.heading).toBeVisible();
    await loginPage.fillCredentials(partnerUser.email, password);
    await loginPage.submit();

    await expect(page).toHaveURL(partnerUser.expectedPath);
    await expect(workspacePage.label(partnerUser.expectedWorkspaceLabel)).toBeVisible();

    const storageState = await page.context().storageState();
    const localStorageKeys = storageState.origins.flatMap((origin) =>
      origin.localStorage.map((item) => item.name),
    );
    expect(localStorageKeys).toEqual(expect.arrayContaining(['token', 'user']));
  });
});
