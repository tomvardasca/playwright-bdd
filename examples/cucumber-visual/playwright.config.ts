import { defineConfig } from '@playwright/test';
import { defineBddConfig } from 'playwright-bdd';

const featuresRoot = process.env.BDD_RUN ?? 'features';
const run = process.env.BDD_RUN ?? '.cache/default';

const testDir = defineBddConfig({
  featuresRoot,
  features: `${featuresRoot}/accounts*.feature`,
  steps: 'features/steps/*.ts',
  outputDir: `${run}/generated`,
});

export default defineConfig({
  testDir,
  workers: 1,
  reporter: [['dot'], ['./counts.ts']],
  outputDir: process.env.BDD_RESULTS ?? `${run}/results`,
  preserveOutput: 'failures-only',
  snapshotPathTemplate: `${run}/goldens/{platform}/{arg}{ext}`,
  updateSnapshots: 'none',
  use: {
    browserName: 'chromium',
    offline: true,
    viewport: { width: 560, height: 420 },
    deviceScaleFactor: 1,
  },
});
