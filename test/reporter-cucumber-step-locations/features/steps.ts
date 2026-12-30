import { createBdd } from 'playwright-bdd';

const { Given } = createBdd();

Given('a step with nested steps', async ({ $test, $testInfo, $bddContext }) => {
  const { file } = $testInfo;
  const { steps } = $bddContext.bddTestData;
  const line = file.endsWith('.feature') ? 'gherkinStepLine' : 'pwStepLine';

  // Both nested steps pass. Neither should supply the result for a later BDD step.
  await $test.step('same location', async () => {}, {
    location: { file, line: steps[1][line], column: 1 },
  });
  await $test.step('same line in another file', async () => {}, {
    location: { file: __filename, line: steps[2][line], column: 1 },
  });
});

Given('a failing step', async ({}) => {
  throw new Error('step failed');
});

Given('a step', async ({}) => {});
