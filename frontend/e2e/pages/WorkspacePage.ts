import { type Locator, type Page } from '@playwright/test';

export class WorkspacePage {
  readonly logoutButton: Locator;

  constructor(private readonly page: Page) {
    this.logoutButton = page.getByRole('button', { name: 'Déconnexion', exact: true });
  }

  label(name: string): Locator {
    return this.page.getByText(name, { exact: true }).first();
  }

  async logout(): Promise<void> {
    await this.logoutButton.click();
  }
}
