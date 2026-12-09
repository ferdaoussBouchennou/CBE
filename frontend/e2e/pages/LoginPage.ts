import { type Locator, type Page } from '@playwright/test';

export class LoginPage {
  readonly email: Locator;
  readonly password: Locator;
  readonly submitButton: Locator;
  readonly heading: Locator;
  readonly registerButton: Locator;

  constructor(private readonly page: Page) {
    this.email = page.getByLabel('Adresse email', { exact: true });
    this.password = page.getByLabel('Mot de passe', { exact: true });
    this.submitButton = page.getByRole('button', { name: 'Se connecter', exact: true });
    this.heading = page.getByRole('heading', { name: 'Bienvenue', exact: true });
    this.registerButton = page.getByRole('button', { name: 'Créer une entreprise', exact: true });
  }

  async goto(): Promise<void> {
    await this.page.goto('/login');
  }

  async submit(): Promise<void> {
    await this.submitButton.click();
  }

  async openRegistration(): Promise<void> {
    await this.registerButton.click();
  }

  async fillCredentials(email: string, password: string): Promise<void> {
    await this.email.fill(email);
    await this.password.fill(password);
  }

  async isFieldValid(locator: Locator): Promise<boolean> {
    return locator.evaluate((element) => (element as HTMLInputElement).checkValidity());
  }
}
