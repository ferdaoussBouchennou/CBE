import { test, expect } from '@playwright/test';
import { HomePage } from '../pages/HomePage';
import { RegisterPage } from '../pages/RegisterPage';

test.describe('Inscription CBE', () => {
  test('Vérifier le retour à l’accueil et afficher/masquer le mot de passe', async ({ page }) => {
    const fictitiousPassword = 'mot-de-passe-fictif-2.2';
    const registerPage = new RegisterPage(page);
    const homePage = new HomePage(page);

    // 1. Ouvrir /register, renseigner un nom d'entreprise fictif et un secteur, puis continuer sans soumettre l'inscription.
    await registerPage.goto();
    await expect(registerPage.companyHeading).toBeVisible();
    await registerPage.fillCompanyDetails('Entreprise fictive e2e', 'Services & conseil');
    await expect(registerPage.companyAddress).toHaveValue('');
    await registerPage.continueToAdministratorStep();
    await expect(registerPage.administratorHeading).toBeVisible();

    // 2. Saisir une valeur fictive dans le champ mot de passe et cliquer sur « Afficher le mot de passe ».
    await registerPage.password.fill(fictitiousPassword);
    await registerPage.showPassword();
    await expect(registerPage.password).toHaveAttribute('type', 'text');
    await expect(registerPage.password).toHaveValue(fictitiousPassword);
    await expect(registerPage.hidePasswordButton).toBeVisible();

    // 3. Cliquer sur « Masquer le mot de passe », puis sur « ← Retour à l’accueil ».
    await registerPage.hidePassword();
    await expect(registerPage.password).toHaveAttribute('type', 'password');
    await expect(registerPage.password).toHaveValue(fictitiousPassword);
    await expect(registerPage.showPasswordButton).toBeVisible();
    await registerPage.returnToHome();
    await expect(page).toHaveURL(/\/$/);
    await expect(homePage.heading).toBeVisible();
    await expect(homePage.loginButton).toBeVisible();
  });
});
