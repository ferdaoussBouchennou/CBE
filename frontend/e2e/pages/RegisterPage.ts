import { type Locator, type Page } from '@playwright/test';

export class RegisterPage {
  readonly companyHeading: Locator;
  readonly administratorHeading: Locator;
  readonly errorAlert: Locator;
  readonly companyName: Locator;
  readonly sector: Locator;
  readonly companyAddress: Locator;
  readonly continueButton: Locator;
  readonly firstName: Locator;
  readonly lastName: Locator;
  readonly email: Locator;
  readonly password: Locator;
  readonly submitButton: Locator;
  readonly showPasswordButton: Locator;
  readonly hidePasswordButton: Locator;
  readonly returnHomeButton: Locator;

  constructor(private readonly page: Page) {
    this.companyHeading = page.getByRole('heading', { name: 'Parlez-nous de votre entreprise', exact: true });
    this.administratorHeading = page.getByRole('heading', { name: 'Créez votre compte administrateur', exact: true });
    this.errorAlert = page.getByRole('alert');
    this.companyName = page.getByLabel('Nom de l’entreprise', { exact: true });
    this.sector = page.locator('select[name="secteur"]');
    this.companyAddress = page.locator('input[name="adresse"]');
    this.continueButton = page.getByRole('button', { name: 'Continuer >', exact: true });
    this.firstName = page.getByLabel('Prénom', { exact: true });
    this.lastName = page.getByLabel('Nom', { exact: true });
    this.email = page.getByLabel('Adresse email professionnelle', { exact: true });
    this.password = page.getByLabel('Mot de passe', { exact: true });
    this.submitButton = page.getByRole('button', { name: 'Créer mon espace >', exact: true });
    this.showPasswordButton = page.getByRole('button', { name: 'Afficher le mot de passe', exact: true });
    this.hidePasswordButton = page.getByRole('button', { name: 'Masquer le mot de passe', exact: true });
    this.returnHomeButton = page.getByRole('button', { name: '← Retour à l’accueil', exact: true });
  }

  async goto(): Promise<void> {
    await this.page.goto('/register');
  }

  async fillCompanyDetails(name: string, sector: string): Promise<void> {
    await this.companyName.fill(name);
    await this.sector.selectOption(sector);
  }

  async continueToAdministratorStep(): Promise<void> {
    await this.continueButton.click();
  }

  async fillAdministratorDetails(firstName: string, lastName: string, email: string, password: string): Promise<void> {
    await this.firstName.fill(firstName);
    await this.lastName.fill(lastName);
    await this.email.fill(email);
    await this.password.fill(password);
  }

  async submit(): Promise<void> {
    await this.submitButton.click();
  }

  async showPassword(): Promise<void> {
    await this.showPasswordButton.click();
  }

  async hidePassword(): Promise<void> {
    await this.hidePasswordButton.click();
  }

  async returnToHome(): Promise<void> {
    await this.returnHomeButton.click();
  }

  async isFieldValid(locator: Locator): Promise<boolean> {
    return locator.evaluate((element) => (element as HTMLInputElement).checkValidity());
  }

  async hasEmailFormatError(): Promise<boolean> {
    return this.email.evaluate((element) => (element as HTMLInputElement).validity.typeMismatch);
  }
}
