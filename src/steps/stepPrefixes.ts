/** Narrow the default step search using literal prefixes of compiled expressions. */
import { CucumberExpression, Node, NodeType } from '@cucumber/cucumber-expressions';
import type { Node as BddNode } from 'bdd-expressions' with { 'resolution-mode': 'import' };
import { AutofillMap } from '../utils/AutofillMap';
import { parameterTypeRegistry } from './parameterTypes';
import type { StepDefinition } from './stepDefinition';
import { stepDefinitions } from './stepRegistry';

// Small registries are cheap to scan and don't need the extra maps.
const MIN_DEFINITIONS = 100;
// Scan directly when copying and sorting candidates would cost more than the saved matches.
const MAX_CANDIDATE_RATIO = 0.8;

type PrefixBuckets = AutofillMap<number, AutofillMap<string, number[]>>;
let index: { length: number; buckets: PrefixBuckets } | undefined;

export function getStepCandidates(text: string): Iterable<StepDefinition> {
  if (stepDefinitions.length < MIN_DEFINITIONS) return stepDefinitions;
  if (index?.length !== stepDefinitions.length) return buildIndex(text);
  return getCandidates(index.buckets, text);
}

// Interleave compilation with matching so errors still surface in registration order.
// Only publish the index once the entire scan has succeeded.
function* buildIndex(text: string) {
  const buckets: PrefixBuckets = new AutofillMap();
  for (const [position, definition] of stepDefinitions.entries()) {
    const prefix = getPrefix(definition);
    const byPrefix = buckets.getOrCreate(prefix.length, () => new AutofillMap());
    byPrefix.getOrCreate(prefix, () => []).push(position);
    if (text.startsWith(prefix)) yield definition;
  }
  index = { length: stepDefinitions.length, buckets };
}

function getCandidates(buckets: PrefixBuckets, text: string) {
  const indices: number[] = [];
  for (const [length, byPrefix] of buckets) {
    // The empty prefix includes every definition we can't safely narrow down.
    const bucket = byPrefix.get(text.slice(0, length));
    if (!bucket) continue;
    if (indices.length + bucket.length >= stepDefinitions.length * MAX_CANDIDATE_RATIO) {
      return stepDefinitions;
    }
    for (const position of bucket) indices.push(position);
  }
  // Overlapping prefixes and the fallback bucket can interleave in registration order.
  return indices.sort((a, b) => a - b).map((position) => stepDefinitions[position]);
}

function getPrefix(definition: StepDefinition) {
  if (definition.usesBddExpression()) return getBddPrefix(definition.expression.ast);
  const { expression } = definition;
  return expression instanceof CucumberExpression ? getCucumberPrefix(expression) : '';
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
