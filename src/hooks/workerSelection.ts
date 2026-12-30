import type { BddFileData } from '../bddData/types';
import { getWorkerHooks, getWorkerHooksToRun, WorkerHook, WorkerHookType } from './worker';

export function getWorkerHooksForFile(type: WorkerHookType, bddFileData: BddFileData) {
  // Hooks and tags can change after generation, so deduplicate only within this lookup.
  const hooks = getWorkerHooks(type);
  const matched = new Set<WorkerHook>();
  if (!hooks.length) return matched;
  for (const tags of relevantTagSets(hooks, bddFileData)) {
    for (const hook of getWorkerHooksToRun(type, tags, hooks)) matched.add(hook);
    if (matched.size === hooks.length) break;
  }
  return matched;
}

function* relevantTagSets(hooks: WorkerHook[], bddFileData: BddFileData) {
  const seen = createTagCheck(hooks);
  for (const { skipped, tags } of bddFileData) {
    if (!skipped && !seen(tags)) yield tags;
  }
}

function createTagCheck(hooks: WorkerHook[]) {
  const literals = new Set<string>();
  for (const hook of hooks) {
    if (!hook.tagsExpression) continue;
    if (!hook.literalTag) return sameAsPreviousTags();
    literals.add(hook.literalTag);
  }

  const seen = new Set<string>();
  return (tags: string[]) => {
    const key = JSON.stringify(tags.filter((tag) => literals.has(tag)));
    if (seen.has(key)) return true;
    seen.add(key);
    return false;
  };
}

// Compound and escaped expressions need all tags. Examples often repeat the previous
// row's tags, but storing every unique tag list can cost more than evaluating the hook.
function sameAsPreviousTags() {
  let previous: string[] | undefined;
  return (tags: string[]) => {
    const last = previous;
    previous = tags;
    return last?.length === tags.length && last.every((tag, i) => tag === tags[i]);
  };
}
