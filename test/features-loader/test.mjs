import fs from 'node:fs';
import { setImmediate } from 'node:timers/promises';
import { TestFilesGenerator } from '../../dist/generate/index.js';
import features, { FeaturesLoader } from '../../dist/gherkin/featuresLoader.js';
import steps from '../../dist/steps/loader.js';
import { expect, test, TestDir } from '../_helpers/index.mjs';

const testDir = new TestDir(import.meta);

for (const method of ['generate', 'extractUnusedSteps']) {
  test(`${testDir.name} (${method} finishes loading steps before reading features)`, async (t) => {
    const files = [testDir.getAbsPath('first.feature'), testDir.getAbsPath('second.feature')];
    const events = [];
    t.mock.method(steps, 'resolveStepFiles', async () => ({ files: [], finalPatterns: [] }));
    t.mock.method(steps, 'loadSteps', async () => {
      await setImmediate();
      events.push('steps loaded');
    });
    t.mock.method(features, 'resolveFeatureFiles', async () => ({ files, finalPatterns: [] }));
    mockReads(t, async (file) => {
      events.push(file);
      return '';
    });

    const generator = new TestFilesGenerator({
      configDir: import.meta.dirname,
      featuresRoot: import.meta.dirname,
      outputDir: testDir.getAbsPath('.features-gen'),
    });
    await generator[method]();

    expect(events).toEqual(['steps loaded', ...files]);
  });
}

test(`${testDir.name} (bounds read-ahead and parses in input order)`, async (t) => {
  const files = Array.from({ length: 32 }, (_, i) => `${i}.feature`);
  let startedBeforeFirstFinished;
  const read = mockReads(t, async (file) => {
    if (file === files[0]) {
      await setImmediate();
      startedBeforeFirstFinished = read.mock.callCount();
    }
    return `Feature: ${file}\n  Scenario: Scenario 1\n    Given a step`;
  });

  const loader = new FeaturesLoader();
  await loader.load(files, {});

  expect(startedBeforeFirstFinished).toBeGreaterThan(1);
  expect(startedBeforeFirstFinished).toBeLessThanOrEqual(8);
  expect(read.mock.callCount()).toBe(files.length);
  expect(loader.gherkinQuery.getSources().map((source) => source.uri)).toEqual(files);
  expect(loader.getDocumentsWithPickles().map((doc) => doc.feature.name)).toEqual(files);
  expect(loader.gherkinQuery.getPickles().map((pickle) => pickle.uri)).toEqual(files);
});

test(`${testDir.name} (reports parse errors in input order)`, async (t) => {
  const files = ['first.feature', 'second.feature'];
  mockReads(t, async (file) => {
    if (file === files[0]) await setImmediate();
    return 'Invalid feature';
  });

  const loader = new FeaturesLoader();
  await loader.load(files, {});

  expect(loader.parseErrors.map((error) => error.source.uri)).toEqual(files);
});

test(`${testDir.name} (throws the first read error in input order)`, async (t) => {
  const firstError = Object.assign(new Error('File not found'), { code: 'ENOENT' });
  const read = mockReads(t, async (file) => {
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

test(`${testDir.name} (does not open a later named pipe after an earlier failure)`, async (t) => {
  const error = new Error('Permission denied');
  t.mock.method(fs.promises, 'stat', async () => ({ isFile: () => false }));
  const read = t.mock.method(fs.promises, 'readFile', async () => {
    await setImmediate();
    throw error;
  });

  const loader = new FeaturesLoader();
  await expect(loader.load(['first.feature', 'pipe.feature'], {})).rejects.toBe(error);
  expect(read.mock.callCount()).toBe(1);
});

test(`${testDir.name} (reads large files only when their turn arrives)`, async (t) => {
  const events = [];
  t.mock.method(fs.promises, 'stat', async () => ({ isFile: () => true, size: 4 * 1024 * 1024 }));
  t.mock.method(fs.promises, 'readFile', async (file) => {
    events.push(file);
    await setImmediate();
    events.push('closed');
    return `Feature: ${file}`;
  });

  const loader = new FeaturesLoader();
  await loader.load(['first.feature', 'large.feature'], {});

  expect(events).toEqual(['first.feature', 'closed', 'large.feature', 'closed']);
});

test(`${testDir.name} (uses a replacement written before its turn)`, async (t) => {
  let version = 1;
  t.mock.method(fs.promises, 'stat', async () => ({ isFile: () => true, ino: version }));
  t.mock.method(fs.promises, 'readFile', async (file) => {
    if (file === 'first.feature') {
      await setImmediate();
      version++;
      return 'Feature: First';
    }
    return `Feature: Version ${version}`;
  });

  const loader = new FeaturesLoader();
  await loader.load(['first.feature', 'second.feature'], {});

  expect(loader.getSourceContent('second.feature')).toBe('Feature: Version 2');
});

test(`${testDir.name} (keeps source and URI together when an input path changes)`, async (t) => {
  const files = ['first.feature', 'second.feature'];
  mockReads(t, async (file) => {
    if (file === files[0]) {
      await setImmediate();
      files[1] = 'replacement.feature';
    }
    return `Feature: ${file}`;
  });

  const loader = new FeaturesLoader();
  await loader.load(files, {});

  expect(loader.getSourceContent('replacement.feature')).toBe('Feature: replacement.feature');
});

test(`${testDir.name} (continues sequentially when only one file can be open)`, async (t) => {
  const files = Array.from({ length: 32 }, (_, i) => `${i}.feature`);
  let open = false;
  let failures = 0;
  mockReads(t, async (file) => {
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
  mockReads(t, async (file) => {
    reads.push(file);
    if (reads.length > 3) throw new Error('Unexpected extra retry');
    throw error;
  });

  const loader = new FeaturesLoader();
  await expect(loader.load(['first.feature', 'second.feature'], {})).rejects.toBe(error);
  expect(reads).toEqual(['first.feature', 'second.feature', 'first.feature']);
  expect(loader.getDocumentsCount()).toBe(0);
});

function mockReads(t, read) {
  const stats = fs.statSync(import.meta.filename);
  t.mock.method(fs.promises, 'stat', async () => stats);
  return t.mock.method(fs.promises, 'readFile', read);
}
