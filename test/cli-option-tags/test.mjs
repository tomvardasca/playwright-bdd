import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { expect } from '@playwright/test';
import { test, execPlaywrightTest, TestDir, BDDGEN_CMD } from '../_helpers/index.mjs';
import { FeaturesLoader } from '../../dist/gherkin/featuresLoader.js';
import { PickleFilter } from '../../dist/gherkin/pickleFilter.js';

const testDir = new TestDir(import.meta);
const ruleFeature = 'features/@path/rule.feature';
const ruleTags = '@path and @include and @rule and @outline and (@smoke or @fast) and not @exclude';

test(testDir.name, () => {
  const outputDir = testDir.getAbsPath('.features-gen');
  testDir.clearDir(outputDir);

  // create file in .features-gen to ensure that it is cleared
  if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir);
  const fileToBeCleared = '.features-gen/foo.spec.js';
  fs.writeFileSync(testDir.getAbsPath(fileToBeCleared), '');

  execPlaywrightTest(testDir.name, `${BDDGEN_CMD} --tags "@include and not @exclude"`);

  // important to keep included files in separate directory (subdir)
  // to ensure that directory structure kept the same when running with tags

  testDir.getAllFiles('features').forEach((relativePath) => {
    const outputFilePath = path.join('.features-gen/features', `${relativePath}.spec.js`);
    const fileName = path.basename(relativePath);
    const shouldExist = !fileName.startsWith('skip');
    const message = `File: ${outputFilePath} expected to ${shouldExist ? 'exist' : 'not exist'}`;
    // use assert as playwright's expect does not show custom message for some reason
    assert(testDir.isFileExists(outputFilePath) === shouldExist, message);
  });

  let fileContents = testDir.getFileContents(
    '.features-gen/features/subdir/include.feature.spec.js',
  );
  expect(fileContents).toContain(`test('scenario 1',`);
  expect(fileContents).not.toContain(`test('scenario 2',`);

  fileContents = testDir.getFileContents('.features-gen/features/subdir/outline.feature.spec.js');
  expect(fileContents).not.toContain(`test('Example #1',`);
  expect(fileContents).not.toContain(`test('Example #2',`);
  expect(fileContents).toContain(`test('Example #3',`);

  expect(testDir.isFileExists(fileToBeCleared)).toEqual(false);
});

test(`${testDir.name} keeps original example numbers and inherited tags`, () => {
  execPlaywrightTest(testDir.name, `${BDDGEN_CMD} --tags "${ruleTags}"`);

  const generated = `.features-gen/${ruleFeature}.spec.js`;
  testDir.expectFileContainsCounts(generated, { "test('": 2 });
  testDir.expectFileContains(generated, [
    "test('Row 3 with state 5', { tag: ['@include', '@rule', '@outline', '@smoke', '@path'] }",
    "test('Example #5', { tag: ['@include', '@rule', '@outline', '@fast', '@path'] }",
  ]);
});

test(`${testDir.name} parses the whole feature but compiles only matching examples`, async () => {
  const loader = new FeaturesLoader();
  await loader.load([testDir.getAbsPath(ruleFeature)], {
    relativeTo: testDir.getAbsPath('.'),
    pickleFilter: new PickleFilter(ruleTags),
  });

  const [document] = loader.getDocumentsWithPickles();
  const { rule } = document.feature.children[1];
  const scenarios = rule.children.map((child) => child.scenario).filter(Boolean);
  expect(scenarios.map((scenario) => scenario.name)).toEqual([
    'Scenario 1',
    'Scenario 2',
    'Scenario 3',
  ]);
  expect(scenarios[0].examples.map((block) => block.tableBody.length)).toEqual([2, 1, 1, 1]);
  expect(document.pickles.map((pickle) => pickle.steps.map((step) => step.text))).toEqual([
    ['state 1', 'state 2', 'state 5'],
    ['state 1', 'state 2', 'state 7'],
  ]);
});

test(`${testDir.name} reports an oversized header in an excluded Examples block`, async () => {
  const outputDir = testDir.getAbsPath('.features-gen');
  fs.mkdirSync(outputDir, { recursive: true });
  const featureFile = path.join(outputDir, 'long-header.feature');
  const examples = (tag, header) => `${tag}\nExamples:\n| ${header} |\n| 1 |\n`;
  fs.writeFileSync(
    featureFile,
    `Feature: feature\nScenario Outline: Scenario 1\nGiven a step\n` +
      examples('@include', 'state') +
      examples('@exclude', 'a'.repeat(100_000)),
  );

  const loader = new FeaturesLoader();
  const loading = loader.load([featureFile], { pickleFilter: new PickleFilter('@include') });
  await expect(loading).rejects.toThrow('Regular expression too large');
  fs.rmSync(featureFile);
});
