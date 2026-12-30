import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { test, expect, TestDir, normalize } from '../_helpers/index.mjs';

const testDir = new TestDir(import.meta);

test(`${testDir.name} (finalizePattern)`, async () => {
  const modulePath = path.resolve('dist/utils/paths.js');
  const { finalizePattern } = await import(pathToFileURL(modulePath));

  expect(finalizePattern('a/steps', 'js')).toEqual('a/steps/**/*.js');
  expect(finalizePattern('a/steps/', 'js')).toEqual('a/steps/**/*.js');
  expect(finalizePattern('a/steps//', 'js')).toEqual('a/steps/**/*.js');
  expect(finalizePattern('a/steps/**', 'js')).toEqual('a/steps/**/*.js');
  expect(finalizePattern('a/steps/*', 'js')).toEqual('a/steps/*.js');
  expect(finalizePattern('a/steps/*.js', 'js')).toEqual('a/steps/*.js');
  expect(finalizePattern('a/steps/**/*.js', 'js')).toEqual('a/steps/**/*.js');

  // backslash (on win)
  if (path.sep === '\\') {
    expect(finalizePattern('a\\steps', 'js')).toEqual('a/steps/**/*.js');
    expect(finalizePattern('a\\steps\\**', 'js')).toEqual('a/steps/**/*.js');
  }
});

test(`${testDir.name} (resolves step IDs in source order and ignores unknown IDs)`, async () => {
  const { findStepByAstNodeIds } = await import('../../dist/gherkin/findStepByAstNodeIds.js');

  for (const length of [3, 64]) {
    const steps = Array.from({ length }, (_, i) => ({ id: String(i), text: 'a step' }));
    steps.push({ ...steps[0] });

    expect(findStepByAstNodeIds(steps, ['2', '0'])).toBe(steps[0]);
    expect(findStepByAstNodeIds(steps, ['row', '1'])).toBe(steps[1]);
    expect(findStepByAstNodeIds(steps, ['row'])).toBeUndefined();
    expect(findStepByAstNodeIds(steps, [])).toBeUndefined();
  }
});

test(`${testDir.name} (reuses source step lookups across Examples rows)`, async () => {
  const { findStepByAstNodeIds } = await import('../../dist/gherkin/findStepByAstNodeIds.js');
  let reads = 0;
  const steps = Array.from({ length: 128 }, (_, i) => ({
    get id() {
      reads++;
      return String(i);
    },
  }));

  expect(findStepByAstNodeIds(steps, ['126', 'row-1'])).toBe(steps[126]);
  reads = 0;
  expect(findStepByAstNodeIds(steps, ['127', 'row-2'])).toBe(steps[127]);
  expect(reads).toBeLessThan(steps.length);
});

test(`${testDir.name} (extractTagsFromPath)`, async () => {
  const modulePath = path.resolve('dist/steps/tags.js');
  const { extractTagsFromPath } = await import(pathToFileURL(modulePath));

  // directories
  expect(extractTagsFromPath(normalize('features/@foo/'))).toEqual(['@foo']);
  expect(extractTagsFromPath(normalize('features/@foo/@bar/'))).toEqual(['@foo', '@bar']);
  expect(extractTagsFromPath(normalize('features/@foo @bar/'))).toEqual(['@foo', '@bar']);
  expect(extractTagsFromPath(normalize('features/tag @foo and @bar/'))).toEqual(['@foo', '@bar']);
  expect(extractTagsFromPath(normalize('features/auth@foo@bar/'))).toEqual(['@foo', '@bar']);
  expect(extractTagsFromPath(normalize('features/@foo,@bar/'))).toEqual(['@foo,', '@bar']);
  expect(extractTagsFromPath(normalize('features/@foo,bar/'))).toEqual(['@foo,bar']);
  expect(extractTagsFromPath(normalize('features/@foo:123/'))).toEqual(['@foo:123']);
  expect(extractTagsFromPath(normalize('foo/node_modules/@foo/'))).toEqual([]);
  expect(extractTagsFromPath(normalize('@bar/node_modules/@foo/@bar/'))).toEqual([]);
  expect(extractTagsFromPath(normalize('/node_modules/@foo/'))).toEqual([]);
  expect(extractTagsFromPath(normalize('/node_modules/@foo/@bar/'))).toEqual([]);
  expect(extractTagsFromPath(normalize('/node_modules/@foo @bar/'))).toEqual([]);
  expect(extractTagsFromPath(normalize('/node_modules/tag @foo and @bar/'))).toEqual([]);
  expect(extractTagsFromPath(normalize('/node_modules/auth@foo@bar/'))).toEqual([]);
  expect(extractTagsFromPath(normalize('/node_modules/@foo,@bar/'))).toEqual([]);
  expect(extractTagsFromPath(normalize('/node_modules/@foo,bar/'))).toEqual([]);
  expect(extractTagsFromPath(normalize('/node_modules/@foo:123/'))).toEqual([]);
  expect(extractTagsFromPath(normalize('@foo/node_modules_bar/@bar:123'))).toEqual([
    '@foo',
    '@bar:123',
  ]);
  expect(extractTagsFromPath(normalize('node_modules/@foo/'))).toEqual([]);
  expect(extractTagsFromPath(normalize('node_modules/@foo/@bar/'))).toEqual([]);
  expect(extractTagsFromPath(normalize('node_modules/@foo @bar/'))).toEqual([]);
  expect(extractTagsFromPath(normalize('node_modules/tag @foo and @bar/'))).toEqual([]);
  expect(extractTagsFromPath(normalize('node_modules/auth@foo@bar/'))).toEqual([]);
  expect(extractTagsFromPath(normalize('node_modules/@foo,@bar/'))).toEqual([]);
  expect(extractTagsFromPath(normalize('node_modules/@foo,bar/'))).toEqual([]);
  expect(extractTagsFromPath(normalize('node_modules/@foo:123/'))).toEqual([]);
  expect(extractTagsFromPath(normalize('node_modules_foo/@bar:123'))).toEqual(['@bar:123']);

  expect(extractTagsFromPath(normalize('features/'))).toEqual([]);
  expect(extractTagsFromPath(normalize('features/@/'))).toEqual([]);

  // filename
  expect(extractTagsFromPath(normalize('features/@foo'))).toEqual(['@foo']);
  expect(extractTagsFromPath(normalize('features/@foo.feature'))).toEqual(['@foo']);
  expect(extractTagsFromPath(normalize('features/@foo.ts'))).toEqual(['@foo']);
  expect(extractTagsFromPath(normalize('features/@foo.steps.ts'))).toEqual(['@foo']);
  expect(extractTagsFromPath(normalize('features/.steps.ts'))).toEqual([]);
  expect(extractTagsFromPath(normalize('features/@'))).toEqual([]);
});

test(`${testDir.name} (step merge options: playwright)`, async () => {
  const { createBdd } = await import('../../dist/index.js');
  const { stepDefinitions } = await import('../../dist/steps/stepRegistry.js');
  const { Given } = createBdd(undefined, { tags: '@default or @alternative' });

  Given('a step', { tags: '@local' }, () => {});

  const { tagsExpression } = stepDefinitions.pop();
  expect(tagsExpression.evaluate(['@alternative', '@local'])).toBe(true);
  expect(tagsExpression.evaluate(['@default'])).toBe(false);
  expect(tagsExpression.evaluate(['@local'])).toBe(false);
});

test(`${testDir.name} (step merge options: cucumber)`, async () => {
  const { createBdd, test: base } = await import('../../dist/index.js');
  const { stepDefinitions } = await import('../../dist/steps/stepRegistry.js');
  const customTest = base.extend({ world: {} });
  const { Given } = createBdd(customTest, {
    worldFixture: 'world',
    tags: '@default or @alternative',
  });

  Given('a step', { tags: '@local' }, function () {});

  const { tagsExpression } = stepDefinitions.pop();
  expect(tagsExpression.evaluate(['@alternative', '@local'])).toBe(true);
  expect(tagsExpression.evaluate(['@default'])).toBe(false);
  expect(tagsExpression.evaluate(['@local'])).toBe(false);
});
