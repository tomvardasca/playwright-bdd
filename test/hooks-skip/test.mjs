import { test, expectCalls, TestDir, execPlaywrightTest } from '../_helpers/index.mjs';

const testDir = new TestDir(import.meta);

test(`${testDir.name} selects worker hooks once when the first scenario is skipped`, () => {
  const stdout = execPlaywrightTest(testDir.name, { env: { FEATURES: 'features/sample.feature' } });

  expectCalls('worker 0: ', stdout, [
    'workerFixtureCommon setup',
    'BeforeAll 1',
    'testFixtureCommon setup',
    'Before 1',
    'a step of Scenario 2',
    'After 1',
    'testFixtureCommon setup',
    'Before 1',
    'a step of Scenario 3',
    'After 1',
    'AfterAll 1',
    'worker hook lookups: beforeAll, afterAll',
  ]);
});
