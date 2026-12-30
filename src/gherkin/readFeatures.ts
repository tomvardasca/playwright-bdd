import fs from 'node:fs';

// In addition to the current file, buffer at most seven small regular files.
const MAX_AHEAD = 7;
const MAX_SOURCE_BYTES = 1024 * 1024;

export async function* readFeatures(files: string[], toUri: (file: string) => string) {
  const pending: ReturnType<typeof readAhead>[] = [];
  const controller = new AbortController();
  let next = 1;
  try {
    for (const file of files) {
      const uri = toUri(file);
      const current = readCurrent(file, pending.shift());
      fillWindow();
      const source = await current.catch(async (error) => {
        if (error?.code !== 'EMFILE' && error?.code !== 'ENFILE') throw error;
        // Release speculative descriptors before retrying and continuing sequentially.
        controller.abort();
        await Promise.all(pending.splice(0));
        return fs.promises.readFile(file, 'utf8');
      });
      yield { uri, source };
    }
  } finally {
    controller.abort();
  }

  function fillWindow() {
    while (!controller.signal.aborted && pending.length < MAX_AHEAD && next < files.length) {
      pending.push(readAhead(files[next++], controller.signal));
    }
  }
}

async function readCurrent(file: string, pending?: ReturnType<typeof readAhead>) {
  const entry = pending && (await pending);
  if (entry?.file !== file || !(await unchanged(file, entry.stats))) {
    return fs.promises.readFile(file, 'utf8');
  }
  if ('error' in entry) throw entry.error;
  return entry.source;
}

async function readAhead(file: string, signal: AbortSignal) {
  const stats = await lstat(file);
  // A speculative open of a named pipe can block a worker even after an earlier read fails.
  if (!stats?.isFile() || stats.size > MAX_SOURCE_BYTES || signal.aborted) return;
  try {
    const source = await fs.promises.readFile(file, {
      encoding: 'utf8',
      // Also guard against replacement with a pipe between stat and open.
      flag: fs.constants.O_RDONLY | fs.constants.O_NONBLOCK,
      signal,
    });
    return { file, stats, source };
  } catch (error) {
    // A later read can fail before its turn or after load() has already rejected.
    return { file, stats, error };
  }
}

async function unchanged(file: string, before: fs.Stats) {
  const after = await lstat(file);
  return (
    after?.dev === before.dev &&
    after.ino === before.ino &&
    after.size === before.size &&
    after.mtimeMs === before.mtimeMs &&
    after.ctimeMs === before.ctimeMs
  );
}

async function lstat(file: string) {
  try {
    // A symlink can point elsewhere during the read and back again before validation.
    return await fs.promises.lstat(file);
  } catch {
    // Defer to the ordinary read for the original error and its position in the input.
    return undefined;
  }
}
