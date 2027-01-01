import { defineConfig } from '@playwright/test';
import { defineBddConfig } from 'playwright-bdd';

const testDir = defineBddConfig({
  features: process.env.FEATURES,
  steps: 'features/steps.ts',
});

export default defineConfig({ testDir, workers: 1 });
