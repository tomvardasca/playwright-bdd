import { rmSync } from 'node:fs';
import {
  BDDGEN_CMD,
  execPlaywrightTest,
  execPlaywrightTestWithError,
  expect,
  expectCalls,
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

test(`${testDir.name}: skips out-of-scope expressions on cache hits in generation and the worker`, () => {
  const output = execPlaywrightTest(testDir.name, {
    env: { FEATURES: 'features/scoped.feature' },
  });
  expectCalls('worker 0: ', output, ['special: first', 'special: second', 'other', 'fallback']);
  // In each process both expressions run on the cold lookup, then once more in their own scope.
  expectStepMatchCalls({
    'a step': {
      'a step:table{DataTable}': { calls: 4, matches: 4 },
      'a {word}': { calls: 4, matches: 4 },
    },
  });
});

test(`${testDir.name}: scopes indexed cache hits by the current keyword and tags`, async (t) => {
  const { PickleStepType } = await import('@cucumber/messages');
  const { createBdd } = await import('../../dist/index.js');
  const { StepFinder } = await import('../../dist/steps/finder.js');
  const { Given, When, Step } = createBdd();
  Given('a step', { tags: '@special' }, () => {});
  When('a step', { tags: '@special' }, () => {});
  Step('a step', () => {});

  const finder = new StepFinder({ useStepIndex: true, matchKeywords: true });
  const tags = ['@special'];
  const step = { text: 'a step', keywordType: PickleStepType.CONTEXT };
  const find = () => finder.findDefinitions(step, tags).map(({ definition }) => definition);
  const [given] = find();
  const matchGiven = t.mock.method(given, 'matchStep');

  step.keywordType = PickleStepType.ACTION;
  expect(find().map((d) => d.keyword)).toEqual(['When']);
  expect(matchGiven.mock.callCount()).toBe(0);
  tags[0] = '@ordinary';
  expect(find().map((d) => d.keyword)).toEqual(['Unknown']);
  tags.length = 0;
  step.keywordType = PickleStepType.UNKNOWN;
  expect(find().map((d) => d.keyword)).toEqual(['Given', 'When', 'Unknown']);

  Given('a step', { tags: '@special' }, () => {});
  tags.push('@special');
  expect(find().map((d) => d.keyword)).toEqual(['Given', 'When', 'Given']);
});

test(`${testDir.name}: preserves parameter type errors from an out-of-scope cached RegExp`, async () => {
  const { createBdd, defineParameterType } = await import('../../dist/index.js');
  const { StepFinder } = await import('../../dist/steps/finder.js');
  const { Given } = createBdd();
  Given('an amber step', () => {});
  Given(/^an (amber) step$/, { tags: '@special' }, () => {});
  defineParameterType({ name: 'firstAmber', regexp: /amber/ });
  const finder = new StepFinder({});
  const find = () => finder.findDefinitions({ text: 'an amber step' }, ['@ordinary']);
  expect(find()).toHaveLength(1);

  defineParameterType({ name: 'secondAmber', regexp: /amber/ });
  expect(find).toThrow('matches multiple parameter types');
});

test(`${testDir.name}: preserves delayed compilation errors from an out-of-scope cached expression`, async () => {
  const { createBdd } = await import('../../dist/index.js');
  const { StepFinder } = await import('../../dist/steps/finder.js');
  const { Given } = createBdd();
  const text = 'a repeated large step';
  Given(text, () => {});
  Given(`${text}(${'京'.repeat(32768)})`, { tags: '@special' }, () => {});
  const finder = new StepFinder({});
  const outcome = (text) => {
    try {
      return finder.findDefinitions({ text }, ['@ordinary']).length;
    } catch (e) {
      return e.message.match(/Regular expression too large/)?.[0];
    }
  };

  // Newer V8 versions report the error only for text stored as a two-byte string.
  outcome(text);
  const twoByteText = ('京'.repeat(20) + text).slice(20);
  expect(twoByteText).toBe(text);
  expect(outcome(twoByteText)).toBe('Regular expression too large');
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

function expectStepMatchCalls(expected) {
  expect(JSON.parse(testDir.getFileContents(matchCallsFile))).toMatchObject(expected);
}
