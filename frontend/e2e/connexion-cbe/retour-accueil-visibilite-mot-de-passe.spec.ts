import { test, expect } from '@playwright/test';
import { HomePage } from '../pages/HomePage';
import { LoginPage } from '../pages/LoginPage';

// spec: specs/connexion-inscription-cbe.plan.md
// seed: e2e/seed.spec.ts

test.describe('Connexion CBE', () => {
  test('Vérifier le retour à l’accueil et afficher/masquer le mot de passe', async ({ page }) => {
    const loginPage = new LoginPage(page);
    const homePage = new HomePage(page);
    const fictitiousPassword = 'mot-de-passe-fictif-1.3';

    // 1. Ouvrir /login.
    await loginPage.goto();
    await expect(loginPage.heading).toBeVisible();

    // 2. Saisir une valeur fictive dans le champ mot de passe et cliquer sur « Afficher le mot de passe ».
    await loginPage.password.fill(fictitiousPassword);
    await loginPage.showPassword();
    await expect(loginPage.password).toHaveAttribute('type', 'text');
    await expect(loginPage.password).toHaveValue(fictitiousPassword);
    await expect(loginPage.hidePasswordButton).toBeVisible();

    // 3. Cliquer sur « Masquer le mot de passe », puis sur « ← Retour à l’accueil ».
    await loginPage.hidePassword();
    await expect(loginPage.password).toHaveAttribute('type', 'password');
    await expect(loginPage.password).toHaveValue(fictitiousPassword);
    await expect(loginPage.showPasswordButton).toBeVisible();
    await loginPage.returnToHome();
    await expect(homePage.heading).toBeVisible();
    await expect(homePage.loginButton).toBeVisible();
  });
});
