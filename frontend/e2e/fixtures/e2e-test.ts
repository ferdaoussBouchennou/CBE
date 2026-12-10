import { test as base, expect } from '@playwright/test';

type E2eFixtures = {
  trackRegistrationForCleanup: (email: string) => void;
};

const generatedE2eEmail = /^test-[0-9]+@cbe-e2e\.test$/;

export const test = base.extend<E2eFixtures>({
  trackRegistrationForCleanup: async ({ request }, use) => {
    const emails = new Set<string>();

    await use((email: string) => {
      if (!generatedE2eEmail.test(email)) {
        throw new Error('Le nettoyage E2E accepte uniquement les emails générés en @cbe-e2e.test.');
      }
      emails.add(email);
    });

    if (emails.size === 0) {
      return;
    }

    const cleanupToken = process.env.CBE_E2E_CLEANUP_TOKEN;
    if (!cleanupToken) {
      throw new Error('CBE_E2E_CLEANUP_TOKEN doit être configuré pour nettoyer les inscriptions E2E.');
    }

    const apiUrl = (process.env.CBE_E2E_API_URL ?? 'http://localhost:8083').replace(/\/+$/, '');
    for (const email of emails) {
      const response = await request.delete(`${apiUrl}/api/e2e-support/registration`, {
        params: { email },
        headers: { 'X-E2E-Cleanup-Token': cleanupToken },
      });

      if (!response.ok()) {
        throw new Error(
          `Le nettoyage E2E a échoué avec le statut HTTP ${response.status()}. Vérifie que le backend utilise le profil e2e et que la base est dédiée aux tests.`,
        );
      }
    }
  },
});

export { expect };
