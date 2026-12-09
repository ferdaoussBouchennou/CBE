import { test, expect } from '@playwright/test';
import { LoginPage } from '../pages/LoginPage';

// spec: specs/connexion-inscription-cbe.plan.md
// seed: e2e/seed.spec.ts

test.describe('Connexion CBE', () => {
  test('Valider les champs requis et le format email', async ({ page }) => {
    const loginPage = new LoginPage(page);

    // 1. Ouvrir /login.
    await loginPage.goto();
    await expect(loginPage.heading).toBeVisible();

    // 2. Cliquer sur « Se connecter » sans renseigner les champs.
    await loginPage.submit();
    await expect.poll(() => loginPage.isFieldValid(loginPage.email)).toBe(false);
    await expect.poll(() => loginPage.isFieldValid(loginPage.password)).toBe(false);
    await expect(page).toHaveURL(/\/login$/);
    await expect(loginPage.heading).toBeVisible();

    // 3. Saisir une adresse email mal formée et une valeur de mot de passe fictive, puis tenter de soumettre.
    await loginPage.fillCredentials('adresse-invalide', 'mot-de-passe-fictif');
    await loginPage.submit();
    await expect.poll(() => loginPage.isFieldValid(loginPage.email)).toBe(false);
    await expect.poll(() => loginPage.isFieldValid(loginPage.password)).toBe(true);
    await expect(page).toHaveURL(/\/login$/);
    await expect(loginPage.heading).toBeVisible();
  });
});