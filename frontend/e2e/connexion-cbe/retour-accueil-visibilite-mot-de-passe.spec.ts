import { test, expect } from '@playwright/test';
import { LoginPage } from '../pages/LoginPage';

// spec: specs/connexion-inscription-cbe.plan.md
// seed: e2e/seed.spec.ts

test.describe('Connexion CBE', () => {
  test('Vérifier le retour à l’accueil et afficher/masquer le mot de passe', async ({ page }) => {
    const loginPage = new LoginPage(page);
    const fictitiousPassword = 'mot-de-passe-fictif-1.3';

    // 1. Ouvrir /login.
    await loginPage.goto();
    await expect(loginPage.heading).toBeVisible();

    // 2. Saisir une valeur fictive dans le champ mot de passe et cliquer sur « Afficher le mot de passe ».
    await loginPage.password.fill(fictitiousPassword);
    await page.getByRole('button', { name: 'Afficher le mot de passe' }).click();
    await expect(loginPage.password).toHaveAttribute('type', 'text');
    await expect(loginPage.password).toHaveValue(fictitiousPassword);
    await expect(page.getByRole('button', { name: 'Masquer le mot de passe' })).toBeVisible();

    // 3. Cliquer sur « Masquer le mot de passe », puis sur « ← Retour à l’accueil ».
    await page.getByRole('button', { name: 'Masquer le mot de passe' }).click();
    await expect(loginPage.password).toHaveAttribute('type', 'password');
    await expect(loginPage.password).toHaveValue(fictitiousPassword);
    await expect(page.getByRole('button', { name: 'Afficher le mot de passe' })).toBeVisible();
    await page.getByRole('button', { name: '← Retour à l’accueil' }).click();
    await expect(page.getByRole('heading', { name: /Vos échanges professionnels/ })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Se connecter' })).toBeVisible();
  });
});
