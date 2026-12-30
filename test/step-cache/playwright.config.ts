import { defineConfig } from '@playwright/test';
import { defineBddConfig, type BDDInputConfig } from 'playwright-bdd';

const testDir = defineBddConfig({
  features: process.env.FEATURES,
  steps: process.env.STEPS || 'features/*.ts',
  matchKeywords: process.env.MATCH_KEYWORDS === '1',
  missingSteps: process.env.MISSING_STEPS as BDDInputConfig['missingSteps'],
});

export default defineConfig({ testDir });
