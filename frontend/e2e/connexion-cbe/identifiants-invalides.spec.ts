import { test, expect } from '@playwright/test';
import { testUsers } from '../data/test-users.js';
import { LoginPage } from '../pages/LoginPage';

// spec: specs/connexion-inscription-cbe.plan.md
// seed: e2e/seed.spec.ts

test.describe('Connexion CBE', () => {
  test("Vérifier les erreurs d'identifiants", async ({ page }) => {
    const adminUser = testUsers.find((user) => user.role === 'admin');
    if (!adminUser) {
      throw new Error('No admin test user is configured in e2e/data/test-users.js.');
    }

    const nonexistentEmail = `inexistant-${Date.now()}@cbe-e2e.test`;
    const invalidCredentialsMessage = 'Identifiants invalides (email ou mot de passe incorrect).';
    const alert = page.getByRole('alert');
    const loginPage = new LoginPage(page);

    // L’impact en base des tentatives échouées n’est pas vérifié dans le plan.

    // 1. Soumettre une adresse inexistante et un mot de passe fictif.
    await loginPage.goto();
    await expect(loginPage.heading).toBeVisible();
    await loginPage.fillCredentials(nonexistentEmail, 'mot-de-passe-fictif-1');
    await loginPage.submit();
    await expect(alert).toHaveText(invalidCredentialsMessage);
    await expect(page).toHaveURL(/\/login$/);
    await expect(loginPage.heading).toBeVisible();

    // 2. Soumettre l’adresse admin avec un mot de passe incorrect, sans utiliser le vrai mot de passe.
    await loginPage.fillCredentials(adminUser.email, 'mot-de-passe-admin-faux-2026');
    await loginPage.submit();
    await expect(alert).toHaveText(invalidCredentialsMessage);
    await expect(page).toHaveURL(/\/login$/);
    await expect(loginPage.heading).toBeVisible();
  });
});
