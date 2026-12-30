import fs from 'node:fs';
import tg from 'tinyglobby';

// tinyglobby treats unreadable directories as empty. A partial set of features
// or hooks could turn a failing suite green, so surface descriptor exhaustion.
export async function globInputs(patterns: string[], options: tg.GlobOptions) {
  let failure: NodeJS.ErrnoException | undefined;
  const files = await tg.glob(patterns, {
    ...options,
    fs: { readdir: readdir as typeof fs.readdir },
  });
  if (failure) throw failure;
  return files;

  function readdir(
    dir: fs.PathLike,
    options: { withFileTypes: true },
    done: (error: NodeJS.ErrnoException | null, files: fs.Dirent[]) => void,
  ) {
    fs.readdir(dir, options, (error, entries) => {
      if (error?.code === 'EMFILE' || error?.code === 'ENFILE') failure ??= error;
      done(error, entries);
    });
  }
}
