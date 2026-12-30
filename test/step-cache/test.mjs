import { rmSync } from 'node:fs';
import { DataTable } from '../../dist/cucumber/DataTable.js';
import { importBddExpressions } from '../../dist/steps/bddExpression/index.js';
import { StepDefinition } from '../../dist/steps/stepDefinition.js';
import { matchWithStepPrefixes } from '../../dist/steps/stepPrefixes.js';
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

test(`${testDir.name}: scans once before filtering short prefixes in generation and the worker`, () => {
  execPlaywrightTest(testDir.name, { env: largeRegistryEnv('literal-prefixes') });
  const calls = readMatchCalls();
  expect(calls['a step']['a step 99 of {int}']).toEqual({ calls: 2, matches: 0 });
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

test(`${testDir.name}: builds prefixes only after the registry stops growing`, (t) => {
  const definitions = largeRegistry();
  const literal = definitions[0].expression.ast.nodes[0];
  const readPrefix = t.mock.method(literal, 'text');
  const find = (text) => matchWithStepPrefixes(definitions, { text });

  for (let i = 100; i < 103; i++) {
    definitions.push(stepDefinition(`a step ${i}`));
    expect(find(`a step ${i}`)).toHaveLength(1);
  }
  expect(readPrefix.mock.callCount()).toBe(0);

  expect(find('a step 1')).toHaveLength(1);
  expect(find('a step 2')).toHaveLength(1);
  expect(readPrefix.mock.callCount()).toBe(1);
});

test(`${testDir.name}: retries a failed matcher before compiling later definitions`, () => {
  const definitions = largeRegistry();
  const find = (text) => matchWithStepPrefixes(definitions, { text });
  expect(find('a step 1')).toHaveLength(1);
  expect(find('a step 2')).toHaveLength(1);

  // V8 accepts the regexp at construction and throws when it is first executed.
  definitions.push(stepDefinition('a'.repeat(32768) + ' {int}'), stepDefinition('a {missing}'));
  expect(() => find('a step 3')).toThrow('Regular expression too large');
  expect(() => find('a step 4')).toThrow('Regular expression too large');
});

test(`${testDir.name}: checks a BDD matcher skipped by an incompatible block argument`, async (t) => {
  await importBddExpressions();
  const definitions = largeRegistry();
  const block = stepDefinition('another step:body{DocString}', { bddExpr: true });
  definitions.push(block);
  const match = t.mock.method(block.expression, 'match');

  const dataTable = new DataTable([['value']]);
  matchWithStepPrefixes(definitions, { text: 'a step 1', dataTable });
  matchWithStepPrefixes(definitions, { text: 'a step 2', dataTable });
  expect(match.mock.callCount()).toBe(1);
  matchWithStepPrefixes(definitions, { text: 'a step 3', docString: '' });
  expect(match.mock.callCount()).toBe(2);
});

test(`${testDir.name}: preserves deferred regexp errors on Unicode text after an ASCII lookup`, () => {
  const definitions = largeRegistry();
  definitions.push(stepDefinition('京'.repeat(32768) + ' {int}'));
  expect(matchWithStepPrefixes(definitions, { text: 'a step 1' })).toHaveLength(1);
  expect(() => matchWithStepPrefixes(definitions, { text: '別' })).toThrow(
    'Regular expression too large',
  );
});

test(`${testDir.name}: lets the matcher resolve collisions between truncated prefixes`, (t) => {
  const definitions = largeRegistry();
  const prefix = 'a'.repeat(128);
  const first = stepDefinition(prefix + ' 1');
  const second = stepDefinition(prefix + 'a 2');
  definitions.push(first, second);
  const match = t.mock.method(first, 'matchStep');
  const find = (text) => matchWithStepPrefixes(definitions, { text }).map((m) => m.definition);
  expect(find('a step')).toEqual([]);
  expect(find('another step')).toEqual([]);
  expect(match.mock.callCount()).toBe(1);
  expect(find(prefix + 'a 2')).toEqual([second]);
  expect(match.mock.callCount()).toBe(2);
  expect(find(prefix + ' 1')).toEqual([first]);
  expect(find(prefix + ' 3')).toEqual([]);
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

function largeRegistry() {
  return Array.from({ length: 100 }, (_, i) => stepDefinition(`a step ${i}`));
}

function stepDefinition(pattern, providedOptions) {
  const fn = () => {};
  return new StepDefinition({
    keyword: 'Given',
    pattern,
    fn,
    originalFn: fn,
    location: { file: import.meta.filename, line: 1, column: 1 },
    providedOptions,
  });
}

function readMatchCalls() {
  return JSON.parse(testDir.getFileContents(matchCallsFile));
}
