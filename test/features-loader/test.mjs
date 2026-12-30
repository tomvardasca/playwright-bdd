import fs from 'node:fs';
import { setImmediate } from 'node:timers/promises';
import { FeaturesLoader } from '../../dist/gherkin/featuresLoader.js';
import { expect, test, TestDir } from '../_helpers/index.mjs';

const testDir = new TestDir(import.meta);

test(`${testDir.name} (bounds read-ahead and parses in input order)`, async (t) => {
  const files = Array.from({ length: 32 }, (_, i) => `${i}.feature`);
  let startedBeforeFirstFinished;
  const read = t.mock.method(fs.promises, 'readFile', async (file) => {
    if (file === files[0]) {
      await setImmediate();
      startedBeforeFirstFinished = read.mock.callCount();
    }
    return `Feature: ${file}\n  Scenario: Scenario 1\n    Given a step`;
  });

  const loader = new FeaturesLoader();
  await loader.load(files, {});

  expect(startedBeforeFirstFinished).toBeGreaterThan(1);
  expect(startedBeforeFirstFinished).toBeLessThan(files.length);
  expect(read.mock.callCount()).toBe(files.length);
  expect(loader.gherkinQuery.getSources().map((source) => source.uri)).toEqual(files);
  expect(loader.getDocumentsWithPickles().map((doc) => doc.feature.name)).toEqual(files);
  expect(loader.gherkinQuery.getPickles().map((pickle) => pickle.uri)).toEqual(files);
});

test(`${testDir.name} (reports parse errors in input order)`, async (t) => {
  const files = ['first.feature', 'second.feature'];
  t.mock.method(fs.promises, 'readFile', async (file) => {
    if (file === files[0]) await setImmediate();
    return 'Invalid feature';
  });

  const loader = new FeaturesLoader();
  await loader.load(files, {});

  expect(loader.parseErrors.map((error) => error.source.uri)).toEqual(files);
});

test(`${testDir.name} (throws the first read error in input order)`, async (t) => {
  const firstError = Object.assign(new Error('File not found'), { code: 'ENOENT' });
  const read = t.mock.method(fs.promises, 'readFile', async (file) => {
    if (file === 'valid.feature') return 'Feature: Valid';
    if (file === 'first.feature') {
      await setImmediate();
      throw firstError;
    }
    throw new Error('Second failure');
  });

  const loader = new FeaturesLoader();
  const files = ['valid.feature', 'first.feature', 'second.feature'];
  await expect(loader.load(files, {})).rejects.toBe(firstError);
  expect(read.mock.callCount()).toBe(files.length);
  expect(loader.getDocumentsCount()).toBe(1);
});

test(`${testDir.name} (continues sequentially when only one file can be open)`, async (t) => {
  const files = Array.from({ length: 32 }, (_, i) => `${i}.feature`);
  let open = false;
  let failures = 0;
  t.mock.method(fs.promises, 'readFile', async (file) => {
    if (open) {
      failures++;
      throw Object.assign(new Error('Too many open files'), { code: 'EMFILE' });
    }
    open = true;
    await setImmediate();
    open = false;
    return `Feature: ${file}`;
  });

  const loader = new FeaturesLoader();
  await loader.load(files, {});

  expect(failures).toBeGreaterThan(0);
  expect(failures).toBeLessThan(files.length - 1);
  expect(loader.getDocumentsWithPickles().map((doc) => doc.feature.name)).toEqual(files);
});

test(`${testDir.name} (retries only once when the file limit persists)`, async (t) => {
  const error = Object.assign(new Error('File limit reached'), { code: 'ENFILE' });
  const reads = [];
  t.mock.method(fs.promises, 'readFile', async (file) => {
    reads.push(file);
    if (reads.length > 3) throw new Error('Unexpected extra retry');
    throw error;
  });

  const loader = new FeaturesLoader();
  await expect(loader.load(['first.feature', 'second.feature'], {})).rejects.toBe(error);
  expect(reads).toEqual(['first.feature', 'second.feature', 'first.feature']);
  expect(loader.getDocumentsCount()).toBe(0);
});
