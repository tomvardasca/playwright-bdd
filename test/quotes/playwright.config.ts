import { defineConfig } from '@playwright/test';
import { defineBddConfig } from 'playwright-bdd';

const inputs = {
  features: process.env.FEATURES || '*.feature',
  steps: process.env.STEPS || 'steps.ts',
};

export default defineConfig({
  projects: [
    {
      name: 'single-quotes',
      testDir: defineBddConfig({
        quotes: 'single',
        outputDir: `.features-gen/single`,
        ...inputs,
      }),
    },
    {
      name: 'double-quotes',
      testDir: defineBddConfig({
        quotes: 'double',
        outputDir: `.features-gen/double`,
        ...inputs,
      }),
    },
    {
      name: 'backtick-quotes',
      testDir: defineBddConfig({
        quotes: 'backtick',
        outputDir: `.features-gen/backtick`,
        ...inputs,
      }),
    },
  ],
});
