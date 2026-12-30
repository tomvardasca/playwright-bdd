/**
 * When a scenario fails and is retried, Playwright re-runs it in a new worker where BeforeAll
 * executes again (credited to attempt 1). TestCase.addHooks() then adds BeforeAll to the shared
 * TestCase, making it appear in attempt 0's messages too — even though BeforeAll in worker 1 was
 * credited to scenario A (the first scenario). The fix: emit SKIPPED (not PASSED/duration=0) for
 * any hook that has no matching pwStep in the current attempt, clearly indicating it did not run
 * as part of that specific attempt.
 */
import { expect } from '@playwright/test';
import {
  DEFAULT_CMD,
  test,
  TestDir,
  execPlaywrightTest,
  playwrightVersion,
} from '../_helpers/index.mjs';
import { getMessagesFromFile } from '../_helpers/reports/messages.mjs';
import { formatMessagesReport } from '../_helpers/reports/messages-formatter.mjs';

// PW >= 1.59 emits an "After Hooks" root step for AfterAll (Worker Cleanup).
// Earlier versions omit it, so the AfterAll hook step is absent from the results.
const hasAfterHooks = playwrightVersion >= '1.59';

const testDir = new TestDir(import.meta);

test(testDir.name, () => {
  testDir.clearDir('actual-reports');

  execPlaywrightTest(testDir.name, { env: { FEATURES: 'features/retry-with-hooks.feature' } });

  testDir.expectFileContains(
    '.features-gen/features/retry-with-hooks.feature.spec.js',
    ']; // bdd-data-end',
  );
  assertReport();
});

test(`${testDir.name}: preserves escaped arguments in a retried, source-mapped Example`, () => {
  testDir.clearDir('actual-reports');
  const feature = 'features/large-metadata.feature';
  // Ten steps per Example put this file at the threshold for JSON lines.
  execPlaywrightTest(testDir.name, {
    cmd: `${DEFAULT_CMD} ${feature}:26`,
    env: { FEATURES: feature, SOURCE_MAPS: 'true' },
  });

  const value = '" \' ` ${literal} \\path\nnext line';
  const spec = `.features-gen/${feature}.spec.js`;
  testDir.expectFileContains(spec, 'JSON.parse(');
  // Older reporters parse each line once and expect an object, even for large files.
  const lines = testDir.getFileContents(spec).split(/\r?\n/);
  const end = lines.findIndex((line) => line.endsWith('// bdd-data-end'));
  const row = JSON.parse(lines[end - 1].replace(/,$/, ''));
  expect(row.pickleLine).toBe(26);
  expect(row.steps[0].textWithKeyword).toBe(`Given a step with ${value}`);
  const messages = readMessages();
  expect(formatMessagesReport(messages)).toContain(
    `Scenario: Scenario 10 [attempt 1]\n  PASS setup all\n  PASS a step with ${value}`,
  );
  const { testCase } = messages.find((message) => message.testCase);
  const attempts = messages.filter((message) => message.testCaseStarted);
  expect(attempts.map(({ testCaseStarted }) => testCaseStarted.testCaseId)).toEqual([
    testCase.id,
    testCase.id,
  ]);
  const step = testCase.testSteps.find((step) => step.pickleStepId);
  expect(step.stepMatchArgumentsLists[0].stepMatchArguments[0].group.value).toBe(value);
});

test(`${testDir.name}: reads earlier serialized rows with mixed line endings`, async () => {
  const { BddDataExtractor } = await import('../../dist/bddData/extractor.js');
  const uri = 'features/nested path/example.feature';
  const row = { pwTestLine: 8, pickleLine: 3, tags: ['@tag'], steps: [] };
  const spec = [
    `// Generated from: ${uri}\r`,
    'const bddFileData = [ // bdd-data-start\r',
    `  ${JSON.stringify(JSON.stringify(row))},`,
    '].map((json) => JSON.parse(json)); // bdd-data-end\r',
  ].join('\n');
  const reader = new BddDataExtractor('example.feature.spec.js', spec);
  expect(reader.extractFeatureUri()).toBe(uri);
  expect(reader.extract()).toEqual([row]);
});

function assertReport() {
  const messages = readMessages();

  expect(formatMessagesReport(messages)).toEqual(
    [
      'Scenario: scenario that always passes [attempt 0]',
      '  PASS setup all',
      '  PASS a step that passes',
      'Scenario: scenario that fails first time [attempt 0]',
      '  SKIP setup all', // BeforeAll SKIPPED — ran in worker 1 but credited to scenario A, not B
      '  FAIL a step that passes the second time',
      hasAfterHooks && '  PASS After Hooks',
      'Scenario: scenario that fails first time [attempt 1]',
      '  PASS setup all',
      '  PASS a step that passes the second time',
      hasAfterHooks && '  SKIP After Hooks', // AfterAll SKIPPED — PW omits Worker Cleanup for passing tests (microsoft/playwright#38350)
    ]
      .filter(Boolean)
      .join('\n'),
  );
}

function readMessages() {
  return getMessagesFromFile(testDir.getAbsPath('actual-reports/messages.ndjson'));
}
