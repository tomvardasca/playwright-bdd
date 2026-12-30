import { arraysEqual } from '../utils/array';
import { setTagsExpression } from './shared';
import type { GeneralStepHook } from './step';

/** One registry per phase, retaining only the most recent selection. */
export class StepHookRegistry {
  private readonly hooks: GeneralStepHook[] = [];
  private hasScopedHooks = false;
  private lastMatch?: { tags: string[]; hooks: GeneralStepHook[] };

  add(hook: GeneralStepHook) {
    setTagsExpression(hook);
    this.hooks.push(hook);
    if (hook.tagsExpression) this.hasScopedHooks = true;
    this.lastMatch = undefined;
  }

  select(tags: string[]) {
    if (!this.hasScopedHooks) return this.hooks.slice();

    const last = this.lastMatch;
    if (last && arraysEqual(last.tags, tags)) return last.hooks.slice();

    const hooks = this.hooks.filter(
      (hook) => !hook.tagsExpression || hook.tagsExpression.evaluate(tags),
    );
    // Avoid copying and comparing long tag lists for small registries.
    // Hooks can edit $tags in place and the invoker reverses the AfterStep list.
    if (tags.length < this.hooks.length) {
      this.lastMatch = { tags: [...tags], hooks: hooks.slice() };
    }
    return hooks;
  }
}
