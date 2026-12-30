import fs from 'node:fs';
import os from 'node:os';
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

test(`${testDir.name}: keeps sibling watch files in order without pairwise scans`, async (t) => {
  const { resolveWatchPaths } = await import('../../dist/cli/watch/paths.js');
  const { default: pathUtils } = await import('../../dist/utils/paths.js');
  const metadata = createWatchMetadata(t);
  const dir = path.dirname(metadata.resolvedConfigFile);
  // Equal-length names should retain their input order, even in reverse lexical order.
  const files = Array.from({ length: 32 }, (_, i) => path.join(dir, `input-${99 - i}.json`));
  for (const file of files) fs.writeFileSync(file, '{}');

  const checks = t.mock.method(pathUtils, 'isPathInside');
  const paths = resolveWatchPaths({ ...metadata, include: [...files, files[0]] });

  expect(paths.roots).toEqual([...files, metadata.resolvedConfigFile]);
  expect(paths.directFilesToWatch).toEqual([metadata.resolvedConfigFile, ...files]);
  // Count containment checks across both passes to avoid a timing-dependent assertion.
  expect(checks.mock.callCount()).toBeLessThanOrEqual(2 * files.length);
});

test(`${testDir.name}: keeps direct files when a missing include adds a parent root`, async (t) => {
  const { resolveWatchPaths } = await import('../../dist/cli/watch/paths.js');
  const metadata = createWatchMetadata(t);
  const dir = path.join(path.dirname(metadata.resolvedConfigFile), 'data');
  const existing = path.join(dir, 'input.json');
  const missing = path.join(dir, 'nested', 'missing.json');
  fs.mkdirSync(dir);
  fs.writeFileSync(existing, '{}');

  const paths = resolveWatchPaths({ ...metadata, include: [existing, missing] });

  expect(paths.roots).toEqual([dir, metadata.resolvedConfigFile]);
  expect(paths.directFilesToWatch).toEqual([metadata.resolvedConfigFile, existing, missing]);
});

test(`${testDir.name}: merges watch exclusions only at directory boundaries`, async (t) => {
  const { resolveWatchPaths } = await import('../../dist/cli/watch/paths.js');
  const metadata = createWatchMetadata(t);
  const dir = path.dirname(metadata.resolvedConfigFile);
  const parent = path.join(dir, 'Out');
  const differentCase = path.join(dir, 'out');
  const sibling = path.join(dir, 'Out2');

  const paths = resolveWatchPaths({
    ...metadata,
    outputDirs: [path.join(parent, 'nested', 'output')],
    exclude: [sibling, parent, differentCase, parent],
  });

  expect(paths.ignoredPaths).toEqual(
    process.platform === 'win32' ? [parent, sibling] : [parent, differentCase, sibling],
  );
});

function createWatchMetadata(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bddgen-watch-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const resolvedConfigFile = path.join(fs.realpathSync.native(dir), 'playwright.config.ts');
  fs.writeFileSync(resolvedConfigFile, '');
  return {
    resolvedConfigFile,
    packageRoot: false,
    gitIgnore: [],
    include: [],
    exclude: [],
    extensions: [],
    featurePatterns: [],
    stepPatterns: [],
    importTestFromFiles: [],
    outputDirs: [],
  };
}
