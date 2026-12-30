import { test, expect, expectCalls, TestDir, execPlaywrightTest } from '../_helpers/index.mjs';

const testDir = new TestDir(import.meta);

test(`${testDir.name} reuses lookups for repeated and unrelated tags after a skipped scenario`, () => {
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
    'testFixtureCommon setup',
    'Before 1',
    'a step of Scenario 4',
    'After 1',
    'AfterAll 1',
    'worker hook lookups: beforeAll, afterAll',
  ]);
});

test(`${testDir.name} collects late worker hooks and changed tags in first-seen order`, () => {
  const stdout = execPlaywrightTest(testDir.name, {
    env: { FEATURES: 'features/runtime-tags/runtime-tags.feature' },
  });

  // Teardown reverses the order in which hooks first matched a scenario.
  expectCalls('worker 0: AfterAll ', stdout, ['added tag', 'late tagged', 'late global', '1']);
  expectCalls('worker 0: worker hook lookups: ', stdout, [
    'beforeAll, afterAll, afterAll, afterAll',
  ]);
});

test(`${testDir.name} matches distinct tag lists for compound worker hooks`, () => {
  const stdout = execPlaywrightTest(testDir.name, {
    env: { FEATURES: 'features/compound-tags/compound-tags.feature' },
  });

  expectCalls('worker 0: AfterAll ', stdout, ['conditional', '1']);
  expectCalls('worker 0: worker hook lookups: ', stdout, ['beforeAll, afterAll, afterAll']);
});

test(`${testDir.name} stops reading rows when every worker hook has matched`, async () => {
  const { workerHookFactory } = await import('../../dist/hooks/worker.js');
  const { getWorkerHooksForFile } = await import('../../dist/hooks/workerSelection.js');
  const beforeAll = workerHookFactory('beforeAll', {});
  beforeAll({ tags: '@active and not @disabled' }, () => {});
  const rows = [
    { tags: ['@active', '@disabled'] },
    { tags: ['@active'] },
    {
      get tags() {
        throw new Error('All hooks already matched');
      },
    },
  ];

  expect([...getWorkerHooksForFile('beforeAll', rows)]).toHaveLength(1);
});
