import { test, expect, TestDir, execPlaywrightTestWithError } from '../_helpers/index.mjs';

const testDir = new TestDir(import.meta);

for (const sourceMaps of [false, true]) {
  const location = sourceMaps ? 'feature' : 'generated';
  test(`${testDir.name} keeps the first matching ${location} file and line`, () => {
    testDir.clearDir('actual-reports');
    execPlaywrightTestWithError(testDir.name, '', { env: { SOURCE_MAPS: String(sourceMaps) } });

    expect(readStepResults()).toEqual([
      ['a step with nested steps', 'passed'],
      ['a failing step', 'failed'],
      ['a step', 'skipped'],
    ]);
  });
}

function readStepResults() {
  const [feature] = JSON.parse(testDir.getFileContents('actual-reports/report.json'));
  return feature.elements[0].steps
    .filter((step) => !step.hidden)
    .map((step) => [step.name, step.result.status]);
}
