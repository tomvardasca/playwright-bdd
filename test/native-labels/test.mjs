import { test, TestDir, execPlaywrightTest } from '../_helpers/index.mjs';

const testDir = new TestDir(import.meta);

test(`${testDir.name} follows label changes and preserves ARIA lookup`, () => {
  execPlaywrightTest(testDir.name, { env: { FEATURES: 'features/explicit.feature' } });
});

test(`${testDir.name} deduplicates controls in document order and keeps strictness`, () => {
  execPlaywrightTest(testDir.name, { env: { FEATURES: 'features/multiple.feature' } });
});
