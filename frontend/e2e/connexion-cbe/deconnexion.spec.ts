import { test, expect } from '@playwright/test';
import { testUsers } from '../data/test-users.js';
import { HomePage } from '../pages/HomePage';
import { LoginPage } from '../pages/LoginPage';
import { WorkspacePage } from '../pages/WorkspacePage';

// spec: specs/connexion-inscription-cbe.plan.md
// seed: e2e/seed.spec.ts

test.describe('Connexion CBE', () => {
  test("Se déconnecter d'une session active", async ({ page }) => {
    const adminUser = testUsers.find((user) => user.role === 'admin');
    if (!adminUser) {
      throw new Error('No admin test user is configured in e2e/data/test-users.js.');
    }

    const password = process.env.CBE_E2E_PASSWORD;
    if (!password) {
      throw new Error('CBE_E2E_PASSWORD must be set to run this test.');
    }

    const loginPage = new LoginPage(page);
    const homePage = new HomePage(page);
    const workspacePage = new WorkspacePage(page);

    // 1. Ouvrir /login et se connecter avec le compte admin existant.
    await loginPage.goto();
    await expect(loginPage.heading).toBeVisible();
    await loginPage.fillCredentials(adminUser.email, password);
    await loginPage.submit();
    await expect(page).toHaveURL(adminUser.expectedPath);
    await expect(workspacePage.label(adminUser.expectedWorkspaceLabel)).toBeVisible();

    // 2. Cliquer sur « Déconnexion ».
    await workspacePage.logout();
    await expect(homePage.heading).toBeVisible();
    await expect(homePage.loginButton).toBeVisible();

    const storageState = await page.context().storageState();
    const localStorageKeys = storageState.origins.flatMap((origin) =>
      origin.localStorage.map((item) => item.name),
    );
    expect(localStorageKeys).not.toContain('token');
    expect(localStorageKeys).not.toContain('user');
  });
});
