import type { BddFileData } from '../bddData/types';
import { getWorkerHookTagNames, getWorkerHooksToRun, WorkerHookType } from './worker';

export function* getWorkerHooksForFile(type: WorkerHookType, bddFileData: BddFileData) {
  // Hooks and tags can change after generation, so deduplicate only within this lookup.
  const hookTags = getWorkerHookTagNames(type);
  const seen = new Set<string>();
  for (const { skipped, tags } of bddFileData) {
    if (skipped) continue;
    const key = JSON.stringify(hookTags ? tags.filter((tag) => hookTags.has(tag)) : tags);
    if (seen.has(key)) continue;
    seen.add(key);
    yield* getWorkerHooksToRun(type, tags);
  }
}
