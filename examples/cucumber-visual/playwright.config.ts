import { defineConfig } from '@playwright/test';
import { defineBddConfig } from 'playwright-bdd';

const featuresRoot = process.env.BDD_RUN ?? 'features';
const run = process.env.BDD_RUN ?? '.cache/default';

// Uncapped frames change animation timing. Use them only for this static comparison.
const fastFrames =
  process.env.BDD_FAST_FRAMES === '1' &&
  (process.env.BDD_MODE === 'match' || process.env.BDD_MODE === 'mismatch');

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
    launchOptions: fastFrames
      ? { args: ['--disable-frame-rate-limit', '--run-all-compositor-stages-before-draw'] }
      : undefined,
    viewport: { width: 560, height: 420 },
    deviceScaleFactor: 1,
  },
});
