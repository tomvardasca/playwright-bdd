import { mock } from 'node:test';
import { createBdd } from 'playwright-bdd';
import { testWithLog } from '../../_helpers/withLog';
import * as workerHooks from '../../node_modules/playwright-bdd/dist/hooks/worker';

type TestFixtures = {
  testFixtureCommon: void;
  testFixture1: void;
};

type WorkerFixtures = {
  workerFixtureCommon: void;
  workerFixture1: void;
};

export const test = testWithLog.extend<TestFixtures, WorkerFixtures>({
  testFixtureCommon: async ({ log }, use) => {
    log(`testFixtureCommon setup`);
    await use();
  },

  testFixture1: async ({ log }, use) => {
    log(`testFixture1 setup`);
    await use();
  },
  workerFixtureCommon: [
    async ({ log }, use) => {
      log(`workerFixtureCommon setup`);
      // Count runtime lookups separately from the hooks that actually execute.
      const lookup = mock.method(workerHooks, 'getWorkerHooksToRun');
      await use();
      lookup.mock.restore();
      const types = lookup.mock.calls.map((call) => call.arguments[0]);
      log(`worker hook lookups: ${types.join(', ')}`);
    },
    { scope: 'worker' },
  ],
  workerFixture1: [
    async ({ log }, use) => {
      log(`workerFixture1 setup`);
      await use();
    },
    { scope: 'worker' },
  ],
});

export const { Given, BeforeScenario, AfterScenario, BeforeWorker, AfterWorker } = createBdd(test);
