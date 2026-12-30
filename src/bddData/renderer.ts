/**
 * Renders BDD data in test file.
 */
import { getStepTextWithKeyword } from '../gherkin/helpers';
import { indent } from '../generate/formatter';
import { FeatureToTestMapper } from '../generate/featureToTestMapper';
import { TestGen } from '../generate/test';
import { BddTestData } from './types';

// Keep small specs readable and avoid transforming thousands of object literals in large specs.
const minStepsForJsonLines = 100;

export class BddDataRenderer {
  static varName = 'bddFileData';

  constructor(
    private tests: TestGen[],
    private featureToTestMapper: FeatureToTestMapper,
  ) {}

  renderFixture() {
    return [
      `$bddFileData: [({}, use) => use(${BddDataRenderer.varName}), { scope: "test", box: true }],`,
    ];
  }

  renderVariable() {
    const stepCount = this.tests.reduce((sum, test) => sum + test.stepsData.size, 0);
    const rows = this.tests.map((test) => JSON.stringify(this.getBddTestData(test)));
    const declaration = `const ${BddDataRenderer.varName} = `;
    if (stepCount >= minStepsForJsonLines) {
      // Reporters can still read one JSON object per line. At runtime skip the marker
      // and the empty last line, and parse each row once for all fixtures and hooks.
      return [
        declaration + 'String.raw`// bdd-data-start',
        ...rows.map((row) => indent(escapeTemplateCharacters(row))),
        "`.split('\\n').slice(1, -1).map((json) => JSON.parse(json)); // bdd-data-end",
      ];
    }
    return [
      declaration + '[ // bdd-data-start',
      ...rows.map((row) => indent(`${row},`)),
      ']; // bdd-data-end',
    ];
  }

  private getBddTestData(test: TestGen): BddTestData {
    const steps = [...test.stepsData.values()].map(
      ({ pickleStep, gherkinStep, isBg, pomFixtureName, matchedDefinition }) => {
        return {
          pwStepLine: this.featureToTestMapper.getPwStepLine(pickleStep),
          gherkinStepLine: gherkinStep.location.line,
          keywordType: pickleStep.type,
          textWithKeyword: getStepTextWithKeyword(gherkinStep.keyword, pickleStep.text),
          isBg: isBg || undefined,
          pomFixtureName,
          stepMatchArguments: matchedDefinition?.getStepMatchArguments(),
        };
      },
    );

    return {
      pwTestLine: this.featureToTestMapper.getPwTestLine(test.pickle),
      pickleLine: test.pickle.location.line,
      skipped: test.skipped || undefined,
      timeout: test.ownTimeout,
      slow: test.slow || undefined,
      tags: test.tags,
      steps,
    };
  }
}

// Use JSON escapes so template delimiters stay literal and JS line separators stay on one line.
function escapeTemplateCharacters(json: string) {
  return json
    .replaceAll('`', '\\u0060')
    .replaceAll('${', '\\u0024{')
    .replaceAll('\u2028', '\\u2028')
    .replaceAll('\u2029', '\\u2029');
}
