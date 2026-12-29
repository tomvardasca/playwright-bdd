import { rmSync } from 'node:fs';
import {
  BDDGEN_CMD,
  execPlaywrightTest,
  execPlaywrightTestWithError,
  expect,
  expectCalls,
  normalize,
  test,
  TestDir,
} from '../_helpers/index.mjs';

const testDir = new TestDir(import.meta);
const matchCallsFile = testDir.getAbsPath('actual-reports/match-calls.json');

test.beforeEach(() => rmSync(matchCallsFile, { force: true }));

test(`${testDir.name}: reuses candidates for a repeated step during generation`, () => {
  execPlaywrightTest(testDir.name, {
    cmd: BDDGEN_CMD,
    env: { FEATURES: 'features/cache-hit.feature' },
  });
  expectStepMatchCalls({
    'I open the catalog': {
      'I open the catalog': { calls: 2 },
      '^I close the catalog$': { calls: 1 },
    },
  });
});

test(`${testDir.name}: passes the actual DocString and DataTable to repeated steps`, () => {
  const output = execPlaywrightTest(testDir.name, {
    env: { FEATURES: 'features/block-arguments.feature' },
  });
  expectCalls('worker 0: ', output, [
    'Given I read a payload (DocString "")',
    'Given I read a payload (DocString "hello")',
    'Given I read a payload (DataTable [["name"],["Alice"]])',
    'Given I read a payload (DataTable [["name"],["Bob"]])',
  ]);
});

test(`${testDir.name}: distinguishes step text from a block argument marker`, () => {
  execPlaywrightTest(testDir.name, { env: { FEATURES: 'features/check-collision.feature' } });
});

test(`${testDir.name}: caches a missing step during generation`, () => {
  execPlaywrightTest(testDir.name, {
    cmd: BDDGEN_CMD,
    env: { FEATURES: 'features/cache-missing-step.feature', MISSING_STEPS: 'fail-on-run' },
  });
  expectStepMatchCalls({
    'I read a payload': {
      'I read a payload:body{DocString}': { calls: 2, matches: 1 },
    },
  });
});

test(`${testDir.name}: reports all candidates when a cached step becomes ambiguous`, () => {
  execPlaywrightTestWithError(
    testDir.name,
    [
      'Multiple definitions matched scenario step',
      "  - Given 'I choose an item'",
      "  - Given '^I choose an item$'",
    ],
    { cmd: BDDGEN_CMD, env: { FEATURES: 'features/ambiguous.feature' } },
  );
});

test(`${testDir.name}: skips unrelated short prefixes in generation and in the worker`, () => {
  execPlaywrightTest(testDir.name, { env: largeRegistryEnv('literal-prefixes') });
  const calls = readMatchCalls();
  for (const i of [1, 12]) {
    const tried = calls[`a step ${i} of ${i + 1}`];
    expect(Object.keys(tried).filter((pattern) => pattern.startsWith('a step '))).toEqual([
      `a step ${i} of {int}`,
    ]);
    expect(tried[`a step ${i} of {int}`]).toEqual({ calls: 2, matches: 2 });
  }
});

test(`${testDir.name}: matches escapes, alternatives, optionals, RegExp and blocks`, () => {
  execPlaywrightTest(testDir.name, { env: largeRegistryEnv('expressions') });
});

test(`${testDir.name}: filters overlapping candidates by keyword and tags on repeated steps`, () => {
  execPlaywrightTest(testDir.name, {
    env: { ...largeRegistryEnv('scoped'), MATCH_KEYWORDS: '1' },
  });
});

test(`${testDir.name}: reports overlapping prefixes and RegExp in registration order`, () => {
  const file = normalize('features/large-registry/steps.ts');
  const variants = [
    `  - Given 'an extra step' # ${file}:27`,
    `  - Given '^an extra step$' # ${file}:28`,
    `  - Given 'an {word} step' # ${file}:29`,
    `  - Given 'an extra step' # ${file}:30`,
  ].join('\n');
  execPlaywrightTestWithError(testDir.name, ['Multiple definitions matched', variants], {
    cmd: BDDGEN_CMD,
    env: largeRegistryEnv('ambiguous'),
  });
});

test(`${testDir.name}: preserves error order and retries matching after the registry grows`, async () => {
  const { createBdd, defineParameterType } = await import('../../dist/index.js');
  const { StepFinder } = await import('../../dist/steps/finder.js');
  const { Given } = createBdd();
  const finder = new StepFinder({ useStepIndex: false });
  const find = (text) => finder.findDefinitions({ text });
  for (let i = 0; i < 100; i++) Given(`a step ${i}`, () => {});

  expect(find('a step 1')).toHaveLength(1);
  expect(find('another step 1')).toHaveLength(0);

  defineParameterType({ name: 'first', regexp: /blue/ });
  defineParameterType({ name: 'second', regexp: /blue/ });
  Given(/^(blue)$/, () => {});
  Given('another step {count}', () => {});

  expect(() => find('blue')).toThrow('matches multiple parameter types');
  expect(() => find('a step 1')).toThrow("Undefined parameter type 'count'");
  expect(() => find('a step 2')).toThrow("Undefined parameter type 'count'");

  defineParameterType({ name: 'count', regexp: /\d+/ });
  expect(find('another step 1')).toHaveLength(1);
  expect(find('another step 2')).toHaveLength(1);
});

function expectStepMatchCalls(expected) {
  expect(readMatchCalls()).toMatchObject(expected);
}

function largeRegistryEnv(feature) {
  return {
    FEATURES: `features/large-registry/${feature}.feature`,
    STEPS: 'features/large-registry/steps.ts',
  };
}

function readMatchCalls() {
  return JSON.parse(testDir.getFileContents(matchCallsFile));
}
