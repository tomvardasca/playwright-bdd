import { defineConfig } from '@playwright/test';
import { defineBddConfig } from 'playwright-bdd';

const testDir = defineBddConfig({
  featuresRoot: 'features',
  features: process.env.FEATURES,
});

export default defineConfig({
  testDir,
  workers: 1,
});
