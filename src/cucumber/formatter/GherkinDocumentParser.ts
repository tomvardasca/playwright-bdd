/**
 * Based on: https://github.com/cucumber/cucumber-js/blob/main/src/formatter/helpers/gherkin_document_parser.ts
 */

import * as messages from '@cucumber/messages';
import { doesHaveValue } from '../valueChecker';

export function getGherkinStepMap(
  gherkinDocument: messages.GherkinDocument,
): Record<string, messages.Step> {
  const result: Record<string, messages.Step> = {};
  gherkinDocument.feature?.children
    .map(extractStepContainers)
    .flat()
    .forEach((x) => x.steps.forEach((step: messages.Step) => (result[step.id] = step)));
  return result;
}

function extractStepContainers(
  child: messages.FeatureChild,
): Array<messages.Scenario | messages.Background> {
  if (doesHaveValue(child.background)) {
    return [child.background];
  } else if (doesHaveValue(child.rule)) {
    return child.rule.children
      .map((ruleChild) =>
        doesHaveValue(ruleChild.background) ? ruleChild.background : ruleChild.scenario,
      )
      .filter((v): v is NonNullable<typeof v> => !!v);
  } else if (doesHaveValue(child.scenario)) {
    return [child.scenario];
  } else {
    throw new Error('Empty step container');
  }
}

export function getGherkinScenarioMap(
  gherkinDocument: messages.GherkinDocument,
): Record<string, messages.Scenario> {
  const result: Record<string, messages.Scenario> = {};
  gherkinDocument.feature?.children
    .map((child: messages.FeatureChild) => {
      if (doesHaveValue(child.rule)) {
        return child.rule.children;
      }
      return [child];
    })
    .flat()
    .forEach((x) => {
      if (x.scenario != null) {
        result[x.scenario.id] = x.scenario;
      }
    });
  return result;
}

export function getGherkinExampleRuleMap(
  gherkinDocument: messages.GherkinDocument,
): Record<string, messages.Rule> {
  const result: Record<string, messages.Rule> = {};
  gherkinDocument.feature?.children
    .filter((x) => x.rule != null)
    .forEach((x) =>
      x?.rule?.children
        .filter((child) => doesHaveValue(child.scenario))
        .forEach((child) => {
          if (child?.scenario?.id && x.rule) result[child.scenario.id] = x.rule;
        }),
    );
  return result;
}

export function getGherkinScenarioLocationMap(
  feature: messages.Feature,
  scenarioMap: Record<string, messages.Scenario>,
): Record<string, messages.Location> {
  const locationMap: Record<string, messages.Location> = {};
  const addLocation = (node: messages.Scenario | messages.TableRow | messages.Tag) => {
    locationMap[node.id] = node.location;
  };

  // The JSON reporter has historically omitted line numbers for Rule tags.
  feature.tags.forEach(addLocation);
  for (const scenario of Object.values(scenarioMap)) {
    addLocation(scenario);
    scenario.tags.forEach(addLocation);
    for (const examples of scenario.examples) {
      examples.tags.forEach(addLocation);
      examples.tableBody.forEach(addLocation);
    }
  }
  return locationMap;
}
