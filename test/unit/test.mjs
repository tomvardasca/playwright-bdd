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

test(`${testDir.name} (step hooks reuse matches and return independent arrays)`, async (t) => {
  const { createBdd } = await import('../../dist/index.js');
  const { getStepHooksToRun } = await import('../../dist/hooks/step.js');
  const { AfterStep } = createBdd(undefined, { tags: '@group' });
  AfterStep({ name: 'first', tags: '@one or @two' }, () => {});
  AfterStep({ name: 'second', tags: 'not @disabled' }, () => {});
  AfterStep({ name: 'disabled', tags: '@disabled' }, () => {});

  const tags = ['@group', '@one'];
  const first = getStepHooksToRun('afterStep', tags);
  const evaluate = t.mock.method(first[0].tagsExpression, 'evaluate');
  first.reverse();
  const second = getStepHooksToRun('afterStep', [...tags]);
  expect(second.map((hook) => hook.options.name)).toEqual(['first', 'second']);
  second.pop();
  expect(getStepHooksToRun('afterStep', tags)).toHaveLength(2);
  expect(evaluate.mock.callCount()).toBe(0);

  tags[1] = '@disabled';
  const updated = getStepHooksToRun('afterStep', tags);
  expect(updated.map((hook) => hook.options.name)).toEqual(['disabled']);
  expect(evaluate.mock.callCount()).toBe(1);
});

test(`${testDir.name} (late step hooks invalidate an empty selection)`, async () => {
  const { createBdd } = await import('../../dist/index.js');
  const { getStepHooksToRun } = await import('../../dist/hooks/step.js');
  const { BeforeStep } = createBdd();
  BeforeStep('@one', () => {});
  BeforeStep('@two', () => {});

  const tags = ['@late'];
  expect(getStepHooksToRun('beforeStep', tags)).toEqual([]);
  const late = () => {};
  BeforeStep('@late', late);
  expect(getStepHooksToRun('beforeStep', tags).map((hook) => hook.fn)).toEqual([late]);
});
