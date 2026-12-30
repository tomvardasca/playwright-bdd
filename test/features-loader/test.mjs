import fs from 'node:fs';
import path from 'node:path';
import { setImmediate } from 'node:timers/promises';
import { TestFilesGenerator } from '../../dist/generate/index.js';
import features, { FeaturesLoader } from '../../dist/gherkin/featuresLoader.js';
import steps from '../../dist/steps/loader.js';
import { expect, test, TestDir } from '../_helpers/index.mjs';

const testDir = new TestDir(import.meta);

test(`${testDir.name} (generation discovers inputs before imports and reads after registration)`, async (t) => {
  const events = [];
  const files = mockInputs(t, events);
  t.mock.method(steps, 'loadStepsFromFile', async () => {
    await setImmediate();
    events.push('test imported');
    return [{ varName: 'test' }];
  });
  const generator = createGenerator({ importTestFrom: { file: 'test.js' } });

  await generator.generate();
  await generator.generate();

  const run = [
    'features found',
    'steps found',
    'steps loaded',
    'test imported',
    ...files,
    'first read finished',
  ];
  expect(events).toEqual([...run, ...run]);
});

test(`${testDir.name} (unused step export still reads features sequentially during registration)`, async (t) => {
  const events = [];
  const files = mockInputs(t, events);

  await createGenerator().extractUnusedSteps();

  expect(events.indexOf('steps loaded')).toBeGreaterThan(events.indexOf(files[0]));
  expect(events.filter((event) => event !== 'steps loaded')).toEqual([
    'features found',
    'steps found',
    files[0],
    'first read finished',
    files[1],
  ]);
});

for (const [dir, code] of [
  ['scenarios', 'EMFILE'],
  ['steps', 'ENFILE'],
]) {
  test(`${testDir.name} (generation preserves output when discovery of ${dir} hits ${code})`, async (t) => {
    const error = Object.assign(new Error('File limit reached'), { code });
    const output = '.cache/discovery/.features-gen/old.spec.js';
    t.after(() => testDir.clearDir('.cache/discovery'));
    testDir.writeFile(output, 'previous output');
    testDir.writeFile('.cache/discovery/features/scenarios/doc.feature', 'Feature: A');
    testDir.writeFile('.cache/discovery/features/steps/steps.js', '');
    const readdir = fs.readdir;
    t.mock.method(fs, 'readdir', (folder, options, done) => {
      if (path.basename(folder) === dir) return queueMicrotask(() => done(error));
      return readdir(folder, options, done);
    });

    await expect(createGenerator().generate()).rejects.toBe(error);
    testDir.expectFileContains(output, 'previous output');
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
  await loader.load(files, { readAhead: true });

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
  await loader.load(files, { readAhead: true });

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
  await expect(loader.load(files, { readAhead: true })).rejects.toBe(firstError);
  expect(read.mock.callCount()).toBe(files.length);
  expect(loader.getDocumentsCount()).toBe(1);
});

test(`${testDir.name} (does not open a later named pipe after an earlier failure)`, async (t) => {
  const error = new Error('Permission denied');
  t.mock.method(fs.promises, 'lstat', async () => ({ isFile: () => false }));
  const read = t.mock.method(fs.promises, 'readFile', async () => {
    await setImmediate();
    throw error;
  });

  const loader = new FeaturesLoader();
  await expect(loader.load(['first.feature', 'pipe.feature'], { readAhead: true })).rejects.toBe(
    error,
  );
  expect(read.mock.callCount()).toBe(1);
});

for (const [kind, stats] of [
  ['large files', { isFile: () => true, size: 4 * 1024 * 1024 }],
  ['symbolic links', { isFile: () => false }],
]) {
  test(`${testDir.name} (reads ${kind} only when their turn arrives)`, async (t) => {
    const events = [];
    t.mock.method(fs.promises, 'lstat', async () => stats);
    t.mock.method(fs.promises, 'stat', async () => fs.statSync(import.meta.filename));
    t.mock.method(fs.promises, 'readFile', async (file) => {
      events.push(file);
      await setImmediate();
      events.push('closed');
      return `Feature: ${file}`;
    });

    const loader = new FeaturesLoader();
    await loader.load(['first.feature', 'second.feature'], { readAhead: true });

    expect(events).toEqual(['first.feature', 'closed', 'second.feature', 'closed']);
  });
}

test(`${testDir.name} (uses a replacement written before its turn)`, async (t) => {
  let version = 1;
  t.mock.method(fs.promises, 'lstat', async () => ({ isFile: () => true, ino: version }));
  t.mock.method(fs.promises, 'readFile', async (file) => {
    if (file === 'first.feature') {
      await setImmediate();
      version++;
      return 'Feature: First';
    }
    return `Feature: Version ${version}`;
  });

  const loader = new FeaturesLoader();
  await loader.load(['first.feature', 'second.feature'], { readAhead: true });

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
  await loader.load(files, { readAhead: true });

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
  await loader.load(files, { readAhead: true });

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
  await expect(loader.load(['first.feature', 'second.feature'], { readAhead: true })).rejects.toBe(
    error,
  );
  expect(reads).toEqual(['first.feature', 'second.feature', 'first.feature']);
  expect(loader.getDocumentsCount()).toBe(0);
});

function createGenerator(options) {
  const configDir = testDir.getAbsPath('.cache/discovery');
  return new TestFilesGenerator({
    configDir,
    featuresRoot: configDir,
    features: 'features/scenarios/*.feature',
    steps: 'features/steps/*.js',
    outputDir: path.join(configDir, '.features-gen'),
    ...options,
  });
}

function mockInputs(t, events) {
  const files = ['first', 'second'].map((name) =>
    testDir.getAbsPath(`.cache/discovery/features/scenarios/${name}.feature`),
  );
  t.mock.method(features, 'resolveFeatureFiles', async () => {
    events.push('features found');
    return { files, finalPatterns: [] };
  });
  t.mock.method(steps, 'resolveStepFiles', async () => {
    events.push('steps found');
    return { files: [], finalPatterns: [] };
  });
  t.mock.method(steps, 'loadSteps', async () => {
    await setImmediate();
    events.push('steps loaded');
  });
  mockReads(t, async (file) => {
    events.push(file);
    await setImmediate();
    if (file === files[0]) events.push('first read finished');
    return '';
  });
  return files;
}

function mockReads(t, read) {
  const stats = fs.statSync(import.meta.filename);
  t.mock.method(fs.promises, 'lstat', async () => stats);
  return t.mock.method(fs.promises, 'readFile', read);
}
