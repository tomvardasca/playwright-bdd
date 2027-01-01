import { Examples, FeatureChild, GherkinDocument, Scenario } from '@cucumber/messages';
import { parse } from '@cucumber/tag-expressions';
import { extractTagsFromPath } from '../utils/tagsFromPath';
import { getTagNames, isScenarioOutline } from './helpers';

// Gherkin builds a RegExp from every Examples header. Node.js rejects very long ones (the limit
// is above 10,000 characters), and that error must not depend on --tags.
const LONG_HEADER_LENGTH = 1000;

/**
 * Compile a subset of the document without changing the original tree used by the renderer.
 * Remember which nodes were excluded so a missing pickle for a selected test is still an error.
 */
export class PickleFilter {
  private readonly expression: ReturnType<typeof parse>;
  private readonly excluded = new WeakSet<Scenario | Examples>();

  constructor(tags: string) {
    this.expression = parse(tags);
  }

  filter(document: GherkinDocument, uri: string): GherkinDocument {
    const { feature } = document;
    if (!feature) return document;

    // Path tags are normally added after compilation, alongside the tags from the feature.
    const tags = [...getTagNames(feature.tags), ...extractTagsFromPath(uri)];
    const children = this.filterChildren(feature.children, tags);
    return { ...document, feature: { ...feature, children } };
  }

  isExcluded(node: Scenario | Examples) {
    return this.excluded.has(node);
  }

  private filterChildren(children: readonly FeatureChild[], tags: string[]): FeatureChild[] {
    return children.flatMap((child): FeatureChild[] => {
      const { rule, scenario } = child;
      if (rule) {
        const ruleTags = [...tags, ...getTagNames(rule.tags)];
        return [{ rule: { ...rule, children: this.filterChildren(rule.children, ruleTags) } }];
      }
      if (!scenario) return [child]; // Keep Backgrounds in their original scopes.
      const selected = this.filterScenario(scenario, tags);
      return selected ? [{ scenario: selected }] : [];
    });
  }

  private filterScenario(scenario: Scenario, tags: string[]) {
    if (!isScenarioOutline(scenario)) return this.matches(scenario, tags) ? scenario : undefined;

    // Tags belong to the entire Examples block. A block can match even when its parent doesn't.
    const scenarioTags = [...tags, ...getTagNames(scenario.tags)];
    const examples = scenario.examples.filter(
      (block) => this.matches(block, scenarioTags) || hasLongHeader(block),
    );
    // Gherkin would compile an outline with no Examples as a regular scenario.
    if (examples.length) return { ...scenario, examples };
  }

  private matches(node: Scenario | Examples, inheritedTags: string[]) {
    if (this.expression.evaluate([...inheritedTags, ...getTagNames(node.tags)])) return true;
    this.excluded.add(node);
    return false;
  }
}

function hasLongHeader({ tableHeader }: Examples) {
  return tableHeader?.cells.some((cell) => cell.value.length > LONG_HEADER_LENGTH);
}
