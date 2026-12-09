import { type Locator, type Page } from '@playwright/test';

export class HomePage {
  readonly heading: Locator;
  readonly loginButton: Locator;

  constructor(page: Page) {
    this.heading = page.getByRole('heading', {
      name: 'Vos échanges professionnels. Unifiés, tracés, maîtrisés.',
      exact: true,
    });
    this.loginButton = page.getByRole('button', { name: 'Se connecter', exact: true });
  }
}
