/** Narrow the default step search using literal prefixes of compiled expressions. */
import { CucumberExpression, Node, NodeType } from '@cucumber/cucumber-expressions';
import type { Node as BddNode } from 'bdd-expressions' with { 'resolution-mode': 'import' };
import { AutofillMap } from '../utils/AutofillMap';
import { getBlockArgumentsKey } from './cache';
import { parameterTypeRegistry } from './parameterTypes';
import { matchDefinitions, StepDefinition, StepMatchInput } from './stepDefinition';

// Small registries are cheap to scan and don't need the extra maps.
const MIN_DEFINITIONS = 100;
// Bound both the number of lengths and the amount of text hashed on every lookup.
const MAX_PREFIX_LENGTH = 64;
// V8 can defer compilation errors for large regexps until it sees a two-byte string.
// Leave unusually large patterns on the scan list even after a successful match pass.
const MAX_REGEXP_LENGTH = 1024;
// Scan directly when copying and sorting candidates would cost more than the saved matches.
const MAX_CANDIDATE_RATIO = 0.8;

type PrefixBuckets = AutofillMap<number, AutofillMap<string, number[]>>;
type PrefixSearch = {
  definitions: readonly StepDefinition[];
  length: number;
  scanned: Set<string>;
  buckets?: PrefixBuckets;
};
let search: PrefixSearch | undefined;

export function matchWithStepPrefixes(
  definitions: readonly StepDefinition[],
  step: StepMatchInput,
) {
  if (definitions.length < MIN_DEFINITIONS) return matchDefinitions(definitions, step);
  const state = getSearchState(definitions);

  // BDD selects a different regexp (or none) for each block argument combination.
  // Execute each variant in registration order before filtering, including on retries.
  const variant = getBlockArgumentsKey(step);
  if (!state.scanned.has(variant)) {
    const matches = matchDefinitions(definitions, step);
    state.scanned.add(variant);
    return matches;
  }

  state.buckets ??= buildIndex(definitions);
  return matchDefinitions(getCandidates(definitions, state.buckets, step.text), step);
}

function getSearchState(definitions: readonly StepDefinition[]) {
  if (search?.definitions !== definitions || search.length !== definitions.length) {
    search = { definitions, length: definitions.length, scanned: new Set() };
  }
  return search;
}

function buildIndex(definitions: readonly StepDefinition[]) {
  const buckets: PrefixBuckets = new AutofillMap();
  for (const [position, definition] of definitions.entries()) {
    const prefix = getPrefix(definition).slice(0, MAX_PREFIX_LENGTH);
    const byPrefix = buckets.getOrCreate(prefix.length, () => new AutofillMap());
    byPrefix.getOrCreate(prefix, () => []).push(position);
  }
  return buckets;
}

function getCandidates(
  definitions: readonly StepDefinition[],
  buckets: PrefixBuckets,
  text: string,
) {
  const indices: number[] = [];
  for (const [length, byPrefix] of buckets) {
    // The empty prefix includes every definition we can't safely narrow down.
    const bucket = byPrefix.get(text.slice(0, length));
    if (!bucket) continue;
    if (indices.length + bucket.length >= definitions.length * MAX_CANDIDATE_RATIO) {
      return definitions;
    }
    for (const position of bucket) indices.push(position);
  }
  // Overlapping prefixes and the fallback bucket can interleave in registration order.
  return indices.sort((a, b) => a - b).map((position) => definitions[position]);
}

function getPrefix(definition: StepDefinition) {
  const expression = getStringExpression(definition);
  if (!expression || expression.regexp.source.length > MAX_REGEXP_LENGTH) return '';
  return expression instanceof CucumberExpression
    ? getCucumberPrefix(expression)
    : getBddPrefix(expression.ast);
}

function getStringExpression(definition: StepDefinition) {
  if (definition.usesBddExpression()) return definition.expression;
  const { expression } = definition;
  if (expression instanceof CucumberExpression) return expression;
}

function getCucumberPrefix(expression: CucumberExpression) {
  const nodes = expression.ast.nodes ?? [];
  // Cucumber embeds custom regexp strings verbatim. An alternative can escape its group.
  if (nodes.some(isCustomParameter)) return '';

  // Only consecutive leading text nodes are mandatory. Their text already decodes escapes.
  let prefix = '';
  for (const node of nodes) {
    if (node.type !== NodeType.text) break;
    prefix += node.text();
  }
  return prefix;
}

function isCustomParameter(node: Node) {
  return (
    node.type === NodeType.parameter &&
    !parameterTypeRegistry.lookupByTypeName(node.text())?.builtin
  );
}

function getBddPrefix(root: BddNode) {
  let prefix = '';
  visit(root);
  return prefix;

  // A parameter, choice or optional ends the prefix even inside a nested sequence.
  function visit(node: BddNode): boolean {
    if (node.kind === 'sequence') return node.children.every(visit);
    if (node.kind !== 'literal') return false;
    prefix += node.value;
    return true;
  }
}
