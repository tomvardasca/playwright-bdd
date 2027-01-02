import { defineConfig } from '@playwright/test';
import { cucumberReporter, defineBddConfig } from 'playwright-bdd';

const testDir = defineBddConfig({
  featuresRoot: 'features',
  features: process.env.FEATURES || 'features/source-maps.feature',
  sourceMaps: process.env.SOURCE_MAPS !== 'false',
});

export default defineConfig({
  testDir,
  reporter: [
    ['line'],
    ['../_helpers/rawJsonReporter.ts', { outputDir: 'actual-reports/raw-json' }],
    cucumberReporter('message', { outputFile: 'actual-reports/messages.ndjson' }),
  ],
});
