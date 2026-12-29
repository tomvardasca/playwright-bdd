/**
 * Worker-scoped fixtures added by playwright-bdd.
 */

import { BDDConfig } from '../config/types';
import { test as base, WorkerInfo } from '@playwright/test';
import { getConfigFromEnv } from '../config/env';
import {
  getWorkerHookTagNames,
  getWorkerHooksToRun,
  runWorkerHooks,
  WorkerHook,
  WorkerHookRunInfo,
  WorkerHookType,
} from '../hooks/worker';
import { loadSteps, resolveStepFiles } from '../steps/loader';
import { BddFileData } from '../bddData/types';
import { TestTypeCommon } from '../playwright/types';
import { withExecutionLock } from '../lock-file/execution';

// BDD fixtures prefixed with '$' to avoid collision with user's fixtures.

// Hide all BDD fixtures in reporter.
const fixtureOptions = { scope: 'worker', box: true } as const;

type WorkerHooksFixture = (
  test: TestTypeCommon,
  fixtures: Record<string, unknown>,
  bddFileData: BddFileData,
) => unknown;

export type BddWorkerFixtures = {
  $workerInfo: WorkerInfo;
  $bddConfig: BDDConfig;
  $runBeforeAllHooks: WorkerHooksFixture;
  $registerAfterAllHooks: WorkerHooksFixture;
};

export const test = base.extend<NonNullable<unknown>, BddWorkerFixtures>({
  $workerInfo: [({}, use, $workerInfo) => use($workerInfo), fixtureOptions],
  $bddConfig: [
    async ({}, use, workerInfo) => {
      const bddConfig = getBddConfig(workerInfo.project.testDir);
      const loadAndUseConfig = async () => {
        const { files } = await resolveStepFiles(bddConfig.configDir, bddConfig.steps);
        await loadSteps(files);
        await use(bddConfig);
      };
      if (bddConfig.lockFile) {
        await withExecutionLock(bddConfig.outputDir, workerInfo, loadAndUseConfig);
      } else {
        await loadAndUseConfig();
      }
    },
    fixtureOptions,
  ],
  $runBeforeAllHooks: [
    // Important unused dependency:
    // - $bddConfig: to load bdd config before hooks
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    async ({ $bddConfig }, use, $workerInfo) => {
      await use(async (test, customFixtures, bddFileData) => {
        const hooksToRun = new Map<WorkerHook, WorkerHookRunInfo>();
        const fixtures = { $workerInfo, ...customFixtures };
        for (const hook of getWorkerHooksForFile('beforeAll', bddFileData)) {
          hooksToRun.set(hook, { test, hook, fixtures });
        }
        await runWorkerHooks(hooksToRun);
      });
    },
    fixtureOptions,
  ],
  // Execution of AfterAll hooks is different from BeforeAll hooks.
  // The main challenge is with tagged AfterAll hooks:
  // We can't detect when the last test for tagged AfterAll hook is executed,
  // especially when there are several test files in a worker or in fullyParallel mode.
  // The solution: collect and run all AfterAll hooks in worker teardown phase.
  // A list of afterAll hooks is populated from test.afterAll() call in each test file.

  $registerAfterAllHooks: [
    // Important unused dependency:
    // - $bddConfig: to load bdd config before hooks
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    async ({ $bddConfig }, use, $workerInfo) => {
      const hooksToRun = new Map<WorkerHook, WorkerHookRunInfo>();

      await use((test, customFixtures, bddFileData) => {
        const fixtures = { $workerInfo, ...customFixtures };
        for (const hook of getWorkerHooksForFile('afterAll', bddFileData)) {
          if (!hooksToRun.has(hook)) hooksToRun.set(hook, { test, hook, fixtures });
        }
      });

      // run AfterAll hooks in FILO order
      const reversedHooksToRun = new Map([...hooksToRun].reverse());
      await runWorkerHooks(reversedHooksToRun);
    },
    fixtureOptions,
  ],
});

function* getWorkerHooksForFile(type: WorkerHookType, bddFileData: BddFileData) {
  // Hooks and tags can change after generation, so deduplicate only within this lookup.
  const hookTags = getWorkerHookTagNames(type);
  const seen = new Set<string>();
  for (const { skipped, tags } of bddFileData) {
    if (skipped) continue;
    const key = JSON.stringify(hookTags ? tags.filter((tag) => hookTags.has(tag)) : tags);
    if (seen.has(key)) continue;
    seen.add(key);
    yield* getWorkerHooksToRun(type, tags);
  }
}

function getBddConfig(testDir: string) {
  const config = getConfigFromEnv(testDir);
  if (!config) {
    throw new Error(`BDD config not found for testDir: "${testDir}"`);
  }
  return config;
}
