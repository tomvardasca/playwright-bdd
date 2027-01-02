/**
 * Renders BDD data in test file.
 */
import { getStepTextWithKeyword } from '../gherkin/helpers';
import { indent, stepCallPrefix } from '../generate/formatter';
import { FeatureToTestMapper } from '../generate/featureToTestMapper';
import { TestGen } from '../generate/test';
import { BddTestData } from './types';

export class BddDataRenderer {
  static varName = 'bddFileData';

  constructor(
    private tests: TestGen[],
    private featureToTestMapper: FeatureToTestMapper,
    private sourceMaps: boolean,
  ) {}

  renderFixture() {
    return [
      `$bddFileData: [({}, use) => use(${BddDataRenderer.varName}), { scope: "test", box: true }],`,
    ];
  }

  renderVariable() {
    const lines = this.tests.map((test) => {
      const data = this.getBddTestData(test);
      return `${JSON.stringify(data)},`;
    });
    return [
      `const ${BddDataRenderer.varName} = [ // bdd-data-start`, // prettier-ignore
      ...lines.map(indent),
      ']; // bdd-data-end',
    ];
  }

  private getBddTestData(test: TestGen): BddTestData {
    const columns: number[] = [];
    const steps = [...test.stepsData.values()].map(
      ({ pickleStep, gherkinStep, isBg, pomFixtureName, matchedDefinition }) => {
        const generated = this.featureToTestMapper.getPwStepLocation(pickleStep);
        columns.push(this.getStepColumn(generated.column, gherkinStep.location.column));
        return {
          pwStepLine: generated.line,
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
      ...this.getReportColumns(columns),
      pwTestLine: this.featureToTestMapper.getPwTestLine(test.pickle),
      pickleLine: test.pickle.location.line,
      skipped: test.skipped || undefined,
      timeout: test.ownTimeout,
      slow: test.slow || undefined,
      tags: test.tags,
      steps,
    };
  }

  private getReportColumns(columns: number[]) {
    const value = columns.every((column) => column === columns[0]) ? columns[0] : columns;
    return this.sourceMaps ? { gherkinStepColumns: value } : { pwStepColumns: value };
  }

  private getStepColumn(generated: number, original?: number) {
    // The mapper points at the start of the statement. V8 reports the called keyword.
    return this.sourceMaps ? (original ?? 1) : generated + stepCallPrefix.length + 1;
  }
}
