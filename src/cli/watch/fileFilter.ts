import type { Stats } from 'node:fs';
import path from 'node:path';
import { removeDuplicates } from '../../utils';
import { isPathInside } from '../../utils/paths';
import { isIgnoredByGitIgnore } from './gitIgnore';
import type { WatchPaths } from './paths';

const ALWAYS_IGNORED = new Set(['.git', 'node_modules', 'test-results', 'playwright-report']);

export function isIgnoredPath(filePath: string, watchPaths: WatchPaths, stats?: Stats) {
  const absolutePath = path.resolve(filePath);
  // Chokidar also checks paths before stat and on unlink. Only prune known regular files
  // so directories remain watched for new and renamed files.
  if (stats?.isFile() && !isWatchedFile(absolutePath, watchPaths)) return true;
  return (
    absolutePath.split(path.sep).some((part) => ALWAYS_IGNORED.has(part)) ||
    watchPaths.ignoredPaths.some((ignoredPath) => isPathInside(ignoredPath, absolutePath)) ||
    isIgnoredByGitIgnore(watchPaths.gitIgnores, absolutePath, stats)
  );
}

export function isWatchedFile(absolutePath: string, watchPaths: WatchPaths) {
  if (watchPaths.directFilesToWatch.includes(absolutePath)) return true;
  return watchPaths.extensions.includes(path.extname(absolutePath).toLowerCase());
}

export function normalizeExtensions(extensions: string[]) {
  return removeDuplicates(
    extensions.map((extension) => {
      const normalized = extension.toLowerCase();
      return normalized.startsWith('.') ? normalized : `.${normalized}`;
    }),
  );
}
