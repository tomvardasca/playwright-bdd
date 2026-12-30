import { createBdd } from 'playwright-bdd';
import { testWithLog } from '../../../_helpers/withLog';

type World = { tags: string[]; step: number };

export const test = testWithLog.extend<{ world: World }>({
  world: ({ $tags }, use) => use({ tags: $tags, step: 0 }),
});

const { Given, BeforeStep, AfterStep } = createBdd(test, { worldFixture: 'world' });

BeforeStep('@initial', ({ $tags, log }) => {
  log('before initial');
  $tags[0] = '@changed';
});

BeforeStep('@changed', ({ log }) => log('before changed'));

Given('a step', function () {
  if (++this.step === 2) this.tags[0] = '@next';
});

AfterStep('@changed and not @next', function ({ log }) {
  log(`after changed ${this.step}`);
});

AfterStep('@next', function ({ $tags, log }) {
  log(`after next ${this.step}`);
  $tags[0] = '@initial';
});
