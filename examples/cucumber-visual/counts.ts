import type { Reporter, TestCase, TestResult, TestStep } from '@playwright/test/reporter';

export default class Counts implements Reporter {
  private steps = 0;
  private screenshots = 0;

  onStepEnd(_test: TestCase, _result: TestResult, step: TestStep) {
    if (step.category === 'test.step') this.steps++;
    if (step.category === 'expect' && step.title.includes('toHaveScreenshot')) this.screenshots++;
  }

  onEnd() {
    process.stdout.write(
      `${this.steps} Gherkin steps, ${this.screenshots} screenshot assertions\n`,
    );
  }
}
