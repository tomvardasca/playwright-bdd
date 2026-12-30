import fs from 'node:fs';

// Bound open files and buffered sources, but always parse in input order.
export async function* readFeatures(files: string[]) {
  const pending = [];
  let next = 0;
  let limit = 8;
  for (const file of files) {
    while (pending.length < limit && next < files.length) {
      pending.push(readFeature(files[next++]));
    }

    const result = await pending.shift()!;
    if ('error' in result) {
      limit = 1;
      yield { file, source: await retryRead(file, result.error, pending) };
    } else {
      yield { file, source: result.source };
    }
  }
}

async function readFeature(featureFile: string) {
  try {
    return { source: await fs.promises.readFile(featureFile, 'utf8') };
  } catch (error) {
    // A later read can fail before its turn or after load() has already rejected.
    return { error };
  }
}

async function retryRead(file: string, error: NodeJS.ErrnoException, pending: Promise<unknown>[]) {
  if (error?.code !== 'EMFILE' && error?.code !== 'ENFILE') throw error;
  // Let the other reads close their files before retrying and continuing sequentially.
  await Promise.all(pending);
  return fs.promises.readFile(file, 'utf8');
}
