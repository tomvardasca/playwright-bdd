import crypto from 'node:crypto';
import path from 'node:path';
import {
  BDDGEN_CMD,
  expect,
  execPlaywrightTest,
  PLAYWRIGHT_CMD,
  test,
  TestDir,
} from '../_helpers/index.mjs';

const testDir = new TestDir(import.meta);
const featureFile = 'features/source-maps.feature';
const generatedFile = '.features-gen/source-maps.feature.spec.js';
const sourceMapFile = `${generatedFile}.map`;

test(testDir.name, () => {
  testDir.clearDir('.features-gen');
  testDir.clearDir('actual-reports');

  const stdout = execPlaywrightTest(testDir.name, {
    cmd: [
      `${BDDGEN_CMD} && ${PLAYWRIGHT_CMD}`,
      'features/source-maps.feature:3',
      'features/source-maps.feature:6',
      'features/source-maps.feature:20',
      'features/source-maps.feature:22',
    ].join(' '),
  });

  expect(stdout).toContain('scenario 1 message');
  expect(stdout).toContain('message1');
  expect(stdout).toContain('message2');
  expect(stdout).not.toContain('message3');
  expect(stdout).toContain('message4');
  expect(stdout).toContain('scenario 2 message');
  expect(stdout).toContain('5 passed');

  testDir.expectFileNotExist(sourceMapFile);

  const { sourceMap, sourceMapContent } = readInlineSourceMap();
  expect(sourceMap.version).toBe(3);
  expect(sourceMap.file).toBe('source-maps.feature.spec.js');
  expect(sourceMap.sources).toEqual(['../features/source-maps.feature']);
  expect(sourceMap.sourcesContent).toEqual([testDir.getFileContents(featureFile)]);

  const sourceHash = crypto.createHash('sha1').update(sourceMapContent).digest('hex').slice(0, 8);
  testDir.expectFileContains(generatedFile, `// Source hash: ${sourceHash}`);

  const file = path.normalize(featureFile);
  checkReporterStepLocations({
    'Given I log "scenario 1 message"': { file, line: 4, column: 5 },
    'Given I log "message1"': { file, line: 7, column: 5 },
    'Given I log "message2"': { file, line: 7, column: 5 },
    'Given I log "message4"': { file, line: 15, column: 5 },
    'Given I log "scenario 2 message"': { file, line: 25, column: 7 },
  });
});

test(`${testDir.name} (disabled)`, () => {
  testDir.clearDir('.features-gen');
  execPlaywrightTest(testDir.name, {
    cmd: BDDGEN_CMD,
    env: { SOURCE_MAPS: 'false' },
  });

  testDir.expectFileNotExist(sourceMapFile);
  testDir.expectFileNotContain(generatedFile, '//# sourceMappingURL=');

  const featureContent = testDir.getFileContents(featureFile);
  const sourceHash = crypto.createHash('sha1').update(featureContent).digest('hex').slice(0, 8);
  testDir.expectFileContains(generatedFile, `// Source hash: ${sourceHash}`);
});

test(`${testDir.name} runs and maps each Rule Background only for its own scenarios`, () => {
  testDir.clearDir('.features-gen');
  testDir.clearDir('actual-reports');
  execPlaywrightTest(testDir.name, {
    cmd: `${BDDGEN_CMD} --tags "not @excluded" && ${PLAYWRIGHT_CMD} --workers=1`,
    env: { FEATURES: 'features/rule-backgrounds.feature' },
  });

  testDir.expectFileContainsCounts('.features-gen/rule-backgrounds.feature.spec.js', {
    'test.beforeEach(': 3,
  });
  expect(readScenarioTraces()).toEqual({
    'Scenario-1': { output: ['feature', 'scenario 1'], lines: [4, 7] },
    'Scenario-2': { output: ['feature', 'first rule', 'scenario 2'], lines: [4, 12, 15] },
    'Scenario-3': { output: ['feature', 'first rule', 'scenario 3'], lines: [4, 12, 15] },
    'Scenario-5': { output: ['feature', 'last rule', 'scenario 5'], lines: [4, 34, 37] },
    'Scenario-6': { output: ['feature', 'scenario 6'], lines: [4, 42] },
  });
});

function readScenarioTraces() {
  return Object.fromEntries(
    readScenarioReports().map(({ name, stdout, steps }) => [
      name,
      { output: stdout.join('').trimEnd().split(/\r?\n/), lines: getStepLines(steps) },
    ]),
  );
}

function checkReporterStepLocations(expectedLocations) {
  const projectDir = testDir.getAbsPath('.');
  const actualLocations = Object.fromEntries(
    readScenarioReports()
      .flatMap(({ steps }) => steps)
      .filter((step) => step.category === 'test.step')
      .map((step) => [
        step.title,
        {
          ...step.location,
          file: path.relative(projectDir, step.location.file),
        },
      ]),
  );

  expect(actualLocations).toEqual(expectedLocations);
}

function readScenarioReports() {
  return testDir.getAllFiles('actual-reports/raw-json').map((file) => ({
    ...JSON.parse(testDir.getFileContents(`actual-reports/raw-json/${file}`)),
    name: path.basename(file, '.json'),
  }));
}

function readInlineSourceMap() {
  const generatedContent = testDir.getFileContents(generatedFile);
  const sourceMapUrl = generatedContent.trimEnd().split('\n').at(-1);
  const prefix = '//# sourceMappingURL=data:application/json;charset=utf-8;base64,';
  expect(sourceMapUrl.startsWith(prefix)).toBe(true);
  const sourceMapContent = Buffer.from(sourceMapUrl.slice(prefix.length), 'base64').toString(
    'utf8',
  );
  expect(sourceMapUrl).toBe(`${prefix}${Buffer.from(sourceMapContent).toString('base64')}`);
  return { sourceMap: JSON.parse(sourceMapContent), sourceMapContent };
}

// Playwright nests Background steps inside beforeEach hooks.
function getStepLines(steps) {
  return steps.flatMap((step) =>
    step.category === 'test.step' ? [step.location.line] : getStepLines(step.steps),
  );
}
