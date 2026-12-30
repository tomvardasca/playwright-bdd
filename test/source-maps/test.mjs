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

test(`${testDir.name} (maps repeated steps in both backgrounds and each example)`, () => {
  const file = testDir.getAbsPath('features/step-locations.feature');
  const example = [
    [file, 4, 5],
    [file, 9, 7],
    [file, 12, 7],
    [file, 13, 7],
  ];
  expect(runRepeatedSteps({ sourceMaps: true })).toEqual([...example, ...example]);
});

test(`${testDir.name} (reports each generated call when source maps are disabled)`, () => {
  const file = testDir.getAbsPath('.features-gen/step-locations.feature.spec.js');
  const backgrounds = [
    [file, 7, 11],
    [file, 13, 13],
  ];
  expect(runRepeatedSteps({ sourceMaps: false })).toEqual([
    ...backgrounds,
    [file, 19, 15],
    [file, 20, 15],
    ...backgrounds,
    [file, 24, 15],
    [file, 25, 15],
  ]);
});

function runRepeatedSteps({ sourceMaps }) {
  testDir.clearDir('.features-gen');
  testDir.clearDir('actual-reports');
  execPlaywrightTest(testDir.name, {
    env: { FEATURES: 'features/step-locations.feature', SOURCE_MAPS: String(sourceMaps) },
  });
  return readReporterSteps().map(({ location }) => [location.file, location.line, location.column]);
}

function checkReporterStepLocations(expectedLocations) {
  const projectDir = testDir.getAbsPath('.');
  const actualLocations = Object.fromEntries(
    readReporterSteps().map((step) => [
      step.title,
      {
        ...step.location,
        file: path.relative(projectDir, step.location.file),
      },
    ]),
  );

  expect(actualLocations).toEqual(expectedLocations);
}

function readReporterSteps() {
  return testDir
    .getAllFiles('actual-reports/raw-json')
    .sort()
    .flatMap((file) => {
      const { steps } = JSON.parse(testDir.getFileContents(`actual-reports/raw-json/${file}`));
      return collectTestSteps(steps);
    });
}

function collectTestSteps(steps = []) {
  // Background steps are nested inside Playwright's before hooks.
  return steps.flatMap((step) =>
    step.category === 'test.step' ? [step] : collectTestSteps(step.steps),
  );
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
