import { Step } from '@cucumber/messages';

// Examples share the same source steps. Let the index go when the document is released.
const stepIndexes = new WeakMap<readonly Step[], Map<string, number>>();

export function findStepByAstNodeIds(steps: readonly Step[], astNodeIds: readonly string[]) {
  // Avoid building an index for short scenarios and backgrounds.
  if (steps.length < 16) return steps.find(({ id }) => astNodeIds.includes(id));

  // An outline step also references its Examples row. Keep the first match in source order.
  const index = getStepIndex(steps);
  let first = steps.length;
  for (const id of astNodeIds) first = Math.min(first, index.get(id) ?? steps.length);
  if (first < steps.length) return steps[first];
}

function getStepIndex(steps: readonly Step[]) {
  const cached = stepIndexes.get(steps);
  if (cached) return cached;

  const index = new Map<string, number>();
  steps.forEach(({ id }, position) => {
    if (!index.has(id)) index.set(id, position);
  });
  stepIndexes.set(steps, index);
  return index;
}
