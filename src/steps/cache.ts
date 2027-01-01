/** Cache candidate definitions by step text and the presence of block arguments. */
import type { CucumberExpression } from '@cucumber/cucumber-expressions';
import type { BddExpression } from 'bdd-expressions' with { 'resolution-mode': 'import' };
import { matchDefinitions, StepDefinition, StepMatchInput } from './stepDefinition';
import { MatchedStepDefinition } from './matchedStepDefinition';
import { stepDefinitions } from './stepRegistry';

// Same limit in UTF-16 units for every string expression, far below V8's compilation limits.
const MAX_SKIPPED_REGEXP_LENGTH = 1024;

const cache = new Map</* step text */ string, StepDefinition[]>();
let stepRegistryLength = stepDefinitions.length;

export function matchFromCache(
  step: StepMatchInput,
  keywordType: StepMatchInput['keywordType'],
  tags?: string[],
) {
  if (isRegistryChanged()) return;

  const cached = cache.get(getCacheKey(step));
  if (!cached) return;
  if (cached.length < 2) return matchDefinitions(cached, step);

  // Skip out-of-scope expressions before rebuilding captures for this step.
  // Keep untagged fallbacks until StepFinder knows which matches succeeded.
  const candidates = cached.filter((definition) => {
    const { tagsExpression } = definition;
    const inScope =
      definition.matchesKeywordType(keywordType) &&
      (!tags?.length || !tagsExpression || tagsExpression.evaluate(tags));
    return inScope || canThrowOnRepeatedMatch(definition);
  });
  return matchDefinitions(candidates, step);
}

export function updateCache(step: StepMatchInput, matchedDefinitions: MatchedStepDefinition[]) {
  if (isRegistryChanged()) invalidateCache();

  const cacheKey = getCacheKey(step);
  // Never retain captures, DocStrings or DataTables from a previous step.
  const definitions = matchedDefinitions.map(({ definition }) => definition);

  cache.set(cacheKey, definitions);
}

function invalidateCache() {
  cache.clear();
  stepRegistryLength = stepDefinitions.length;
}

function isRegistryChanged() {
  return stepDefinitions.length !== stepRegistryLength;
}

function getCacheKey(step: StepMatchInput) {
  const hasDocString = step.docString !== undefined;
  const hasDataTable = step.dataTable !== undefined;
  return `${hasDocString}:${hasDataTable}:${step.text}`;
}

/** Matching such definitions again can throw, so they can't be skipped even when out of scope. */
function canThrowOnRepeatedMatch({ pattern, expression }: StepDefinition) {
  // RegExp captures resolve parameter types on every match.
  if (typeof pattern !== 'string') return true;
  // V8 compiles separately for one-byte and two-byte strings. The same step text can arrive in
  // either form, and a large expression can fail to compile for just one of them.
  const { regexp } = expression as CucumberExpression | BddExpression;
  return regexp.source.length > MAX_SKIPPED_REGEXP_LENGTH;
}
