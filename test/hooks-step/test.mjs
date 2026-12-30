import {
  test,
  expect,
  expectCalls,
  TestDir,
  execPlaywrightTest,
  execPlaywrightTestWithError,
} from '../_helpers/index.mjs';

const testDir = new TestDir(import.meta);

test(`${testDir.name} (simple)`, () => {
  const stdout = execPlaywrightTest(testDir.name, {
    env: { FEATURE: 'simple' },
  });

  expectCalls('worker 0: ', stdout, [
    // scenario 1
    'testFixtureCommon setup',

    'BeforeStep 1',
    'BeforeStep 2',
    'step 1',
    'AfterStep 2',
    'AfterStep 1',

    'BeforeStep 1',
    'BeforeStep 2',
    'step 2',
    'AfterStep 2',
    'AfterStep 1',

    // scenario 2
    'testFixtureCommon setup',
    'testFixtureScenario2 setup',

    'BeforeStep 1',
    'BeforeStep 2',
    'BeforeStep 3 (@scenario2)',
    'step 3',
    'AfterStep 3 (@scenario2)',
    'AfterStep 2',
    'AfterStep 1',

    'BeforeStep 1',
    'BeforeStep 2',
    'BeforeStep 3 (@scenario2)',
    'step 4',
    'AfterStep 3 (@scenario2)',
    'AfterStep 2',
    'AfterStep 1',
  ]);
});

test(`${testDir.name} (reselects hooks after tag changes and uses the current World)`, () => {
  const stdout = execPlaywrightTest(testDir.name, {
    env: {
      FEATURES: 'features/mutable-tags/mutable-tags.feature',
      STEPS: 'features/mutable-tags/steps.ts',
    },
  });

  expectCalls('worker 0: ', stdout, [
    'before initial',
    'after changed 1',
    'before changed',
    'after next 2',
    'before initial',
    'after changed 3',
    // Same tags in the next scenario, with a fresh World.
    'before initial',
    'after changed 1',
  ]);
});

test(`${testDir.name} (with bg)`, () => {
  const stdout = execPlaywrightTest(testDir.name, {
    env: { FEATURE: 'with-bg' },
  });

  expectCalls('worker 0: ', stdout, [
    'testFixtureCommon setup',

    'BeforeStep 1',
    'BeforeStep 2',
    'bg step of scenario 1',
    'AfterStep 2',
    'AfterStep 1',

    'BeforeStep 1',
    'BeforeStep 2',
    'step 1',
    'AfterStep 2',
    'AfterStep 1',
  ]);
});

test(`${testDir.name} (decorators)`, () => {
  const stdout = execPlaywrightTest(testDir.name, {
    env: { FEATURE: 'decorators' },
  });

  expectCalls('worker 0: ', stdout, [
    'testFixtureCommon setup',

    'BeforeStep 1',
    'BeforeStep 2',
    'decorator step 1',
    'AfterStep 2',
    'AfterStep 1',

    'BeforeStep 1',
    'BeforeStep 2',
    'decorator step 2',
    'AfterStep 2',
    'AfterStep 1',
  ]);
});

test(`${testDir.name} (error)`, () => {
  const stdout = execPlaywrightTestWithError(testDir.name, '', {
    env: { FEATURE: 'error' },
  });

  expectCalls('worker 0: ', stdout, [
    // scenario 1
    'testFixtureCommon setup',

    'BeforeStep 1',
    'BeforeStep with error',
  ]);

  expectCalls('worker 1: ', stdout, [
    // scenario 2
    'testFixtureCommon setup',

    'BeforeStep 1',
    'BeforeStep 2',
    'step 3',
    'AfterStep error: unset',
    'AfterStep 2',
    'AfterStep with error',
    'AfterStep 1',
  ]);

  expectCalls('worker 2: ', stdout, [
    // scenario 3
    'testFixtureCommon setup',

    'BeforeStep 1',
    'BeforeStep 2',
    'step with error',
    'AfterStep error: set',
    'AfterStep 2',
    'AfterStep with error',
    'AfterStep 1',
  ]);

  expectCalls('worker 3: ', stdout, [
    // scenario 4
    'testFixtureCommon setup',

    'BeforeStep 1',
    'BeforeStep 2',
    'step with skip',
    'AfterStep error: set',
    'AfterStep 2',
    'AfterStep 1',
    // The following BDD step is skipped by Playwright and is not invoked.

    // scenario 5
    'testFixtureCommon setup',

    'BeforeStep 1',
    'BeforeStep 2',
    'step with timeout',
    // Playwright interrupts on test timeout before AfterStep can run.
    // The following BDD step is skipped by Playwright and is not invoked.
  ]);
});

test(`${testDir.name} (error precedence)`, () => {
  const stdout = execPlaywrightTestWithError(testDir.name, 'Original step error', {
    env: { FEATURE: 'error-precedence' },
  });

  expect(stdout).not.toContain('AfterStep hook error');

  expectCalls('worker 0: ', stdout, [
    'testFixtureCommon setup',
    'BeforeStep 1',
    'BeforeStep 2',
    'step with original error',
    'AfterStep 2',
    'AfterStep with error',
    'AfterStep 1',
  ]);
});
