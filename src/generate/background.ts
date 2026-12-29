/**
 * Manages backgrounds: fill info about background steps and fixtures.
 * Note: per gherkin syntax, background section must appear before scenarios.
 */
import { Background, PickleStep, Step } from '@cucumber/messages';
import { StepData } from './test';
import { AutofillMap } from '../utils/AutofillMap';
import { Formatter } from './formatter';
import { getKeywordEng, KeywordsMap } from './i18n';

export class BackgroundGen {
  private steps = new AutofillMap<Step, StepData[]>();

  constructor(
    private formatter: Formatter,
    private i18nKeywordsMap: KeywordsMap | undefined,
    private bg: Background,
  ) {}

  findGherkinStep(pickleStep: PickleStep) {
    return this.bg.steps.find((step) => pickleStep.astNodeIds.includes(step.id));
  }

  addStepData(stepData: StepData) {
    if (this.bg.steps.includes(stepData.gherkinStep)) {
      this.steps.getOrCreate(stepData.gherkinStep, () => []).push(stepData);
      return true;
    }
  }

  render() {
    if (!this.steps.size) return [];

    const bgFixtureNames: string[] = [];
    const stepLines = this.bg.steps.map((gherkinStep) => {
      const keywordEng = getKeywordEng(this.i18nKeywordsMap, gherkinStep.keyword);
      // bg step can have several stepData - one per scenario that uses this bg
      const stepDataArr = this.steps.get(gherkinStep) || [];
      // take first, b/c for bg steps text and argument are the same in all pickle steps
      const firstPickleStep = stepDataArr[0]?.pickleStep;
      if (!firstPickleStep) {
        throw new Error(`Cannot find pickle step for background step: ${gherkinStep.id}`);
      }
      const stepFixtureNames: string[] = [];
      stepDataArr.forEach(({ fixtureNames }) => stepFixtureNames.push(...fixtureNames));
      const pickleStepIds = stepDataArr.map(({ pickleStep }) => pickleStep.id) || [];
      bgFixtureNames.push(keywordEng, ...stepFixtureNames);
      return this.formatter.step(
        keywordEng,
        firstPickleStep.text,
        firstPickleStep.argument,
        new Set(stepFixtureNames),
        pickleStepIds,
      );
    });

    const title = this.getTitle();
    return this.formatter.beforeEach(title, new Set(bgFixtureNames), stepLines);
  }

  private getTitle() {
    return [this.bg.keyword, this.bg.name].filter(Boolean).join(': ');
  }
}
