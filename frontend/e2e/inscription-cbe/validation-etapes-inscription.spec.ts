import { test, expect } from '@playwright/test';
import { RegisterPage } from '../pages/RegisterPage';

test.describe('Inscription CBE', () => {
  test('Vérifier les validations des étapes entreprise et administrateur — aucun envoi au backend si la validation navigateur bloque', async ({ page }) => {
    const registrationRequests: string[] = [];
    await page.route('**/auth/register', async (route) => {
      if (route.request().method() === 'POST') {
        registrationRequests.push(route.request().url());
        await route.abort();
        return;
      }
      await route.continue();
    });

    // 1. Ouvrir /register et soumettre l’étape entreprise sans remplir de champs.
    const registerPage = new RegisterPage(page);
    await registerPage.goto();
    await expect(registerPage.companyHeading).toBeVisible();
    await registerPage.continueToAdministratorStep();
    await expect.poll(() => registerPage.isFieldValid(registerPage.companyName)).toBe(false);
    await expect.poll(() => registerPage.isFieldValid(registerPage.sector)).toBe(false);
    await expect(page).toHaveURL(/\/register$/);
    await expect(registerPage.companyHeading).toBeVisible();
    expect(registrationRequests).toHaveLength(0);

    // 2. Renseigner un nom d’entreprise fictif, choisir un secteur, puis continuer sans adresse.
    await registerPage.fillCompanyDetails('Entreprise fictive e2e', 'Services & conseil');
    await expect(registerPage.companyAddress).toHaveValue('');
    await registerPage.continueToAdministratorStep();
    await expect(registerPage.administratorHeading).toBeVisible();

    // 3. Saisir des données fictives avec un email mal formé et un mot de passe de cinq caractères, puis tenter de créer l’espace.
    await registerPage.fillAdministratorDetails('Test', 'E2E', 'adresse-invalide', 'abcde');
    await registerPage.submit();

    await expect.poll(() => registerPage.isFieldValid(registerPage.email)).toBe(false);
    await expect.poll(() => registerPage.hasEmailFormatError()).toBe(true);
    await expect(registerPage.password).toHaveAttribute('minlength', '6');
    await expect(registerPage.password).toHaveValue('abcde');
    await expect.poll(() => registerPage.isFieldValid(registerPage.password)).toBe(false);
    await expect(page).toHaveURL(/\/register$/);
    await expect(registerPage.administratorHeading).toBeVisible();
    expect(registrationRequests).toHaveLength(0);
  });
});
