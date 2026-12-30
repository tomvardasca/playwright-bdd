import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { test, expect, TestDir, normalize } from '../_helpers/index.mjs';

const testDir = new TestDir(import.meta);

test(`${testDir.name} (looks up BDD test data by feature or generated line in any order)`, async () => {
  const { findBddTestData } = await import('../../dist/bddData/findByLine.js');
  const data = [
    { pickleLine: 3, pwTestLine: 6 },
    { pickleLine: 6, pwTestLine: 10 },
    { pickleLine: 15, pwTestLine: 14 },
  ];

  expect(findBddTestData(data, 14, false)).toBe(data[2]);
  expect(findBddTestData(data, 6, true)).toBe(data[1]);
  expect(findBddTestData(data, 6, false)).toBe(data[0]);
  expect(findBddTestData(data, 14, true)).toBeUndefined();
  expect(findBddTestData([], 6, false)).toBeUndefined();
});

test(`${testDir.name} (looks up metadata reordered by a step)`, async () => {
  const { findBddTestData } = await import('../../dist/bddData/findByLine.js');
  const data = [
    { pickleLine: 3, pwTestLine: 6 },
    { pickleLine: 6, pwTestLine: 10 },
    { pickleLine: 15, pwTestLine: 14 },
  ].reverse();

  expect(findBddTestData(data, 15, true)).toBe(data[0]);
  expect(findBddTestData(data, 6, false)).toBe(data[2]);
});

test(`${testDir.name} (finds exact pickle lines without scanning every row)`, async () => {
  const { findPickleByLine } = await import('../../dist/bddData/findByLine.js');
  let reads = 0;
  const pickles = Array.from({ length: 1024 }, (_, index) => ({
    get location() {
      reads++;
      return { line: 2 * index + 1 };
    },
  }));

  expect(findPickleByLine(pickles, 2047)).toBe(pickles.at(-1));
  expect(findPickleByLine(pickles, 2046)).toBeUndefined();
  expect(findPickleByLine(pickles, 1)).toBe(pickles[0]);
  expect(reads).toBeLessThan(pickles.length);
});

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
