import { type Locator, type Page } from '@playwright/test';

export class AdminPage {
  readonly workspaceLabel: Locator;

  constructor(page: Page) {
    this.workspaceLabel = page.getByText('ESPACE ENTREPRISE', { exact: true }).first();
  }
}
