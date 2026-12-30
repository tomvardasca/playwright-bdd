import { defineConfig } from '@playwright/test';
import { cucumberReporter, defineBddConfig } from 'playwright-bdd';

export default defineConfig({
  testDir: defineBddConfig({
    featuresRoot: 'features',
    sourceMaps: process.env.SOURCE_MAPS === 'true',
  }),
  reporter: [cucumberReporter('json', { outputFile: 'actual-reports/report.json' })],
});
