import { test as base, createBdd } from 'playwright-bdd';
import { World } from './world';

export const test = base.extend<{ world: World }>({
  // Requesting the page fixture would also launch Chromium in the data-only run.
  world:
    process.env.BDD_MODE === 'nonvisual'
      ? ({}, use) => use(new World())
      : ({ page }, use) => use(new World(page)),
});

export const { Given, When, Then } = createBdd(test, { worldFixture: 'world' });
