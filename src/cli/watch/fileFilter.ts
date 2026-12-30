import type { Stats } from 'node:fs';
import path from 'node:path';
import { removeDuplicates } from '../../utils';
import { isPathInside } from '../../utils/paths';
import { isIgnoredByGitIgnore } from './gitIgnore';
import type { WatchPaths } from './paths';

const ALWAYS_IGNORED = new Set(['.git', 'node_modules', 'test-results', 'playwright-report']);

export function createFileFilter(watchPaths: WatchPaths) {
  // Keep the ordered list for config comparisons, but avoid scanning it for every file.
  const directFiles = new Set(watchPaths.directFilesToWatch);
  const isWatchedFile = (absolutePath: string) =>
    directFiles.has(absolutePath) ||
    watchPaths.extensions.includes(path.extname(absolutePath).toLowerCase());

  const isIgnoredPath = (filePath: string, stats?: Stats) => {
    const absolutePath = path.resolve(filePath);
    // Chokidar also checks paths before stat and on unlink. Only prune known regular files
    // so directories remain watched for new and renamed files.
    if (stats?.isFile() && !isWatchedFile(absolutePath)) return true;
    return (
      absolutePath.split(path.sep).some((part) => ALWAYS_IGNORED.has(part)) ||
      watchPaths.ignoredPaths.some((ignoredPath) => isPathInside(ignoredPath, absolutePath)) ||
      isIgnoredByGitIgnore(watchPaths.gitIgnores, absolutePath, stats)
    );
  };

  return { isIgnoredPath, isWatchedFile };
}

export function normalizeExtensions(extensions: string[]) {
  return removeDuplicates(
    extensions.map((extension) => {
      const normalized = extension.toLowerCase();
      return normalized.startsWith('.') ? normalized : `.${normalized}`;
    }),
  );
}
