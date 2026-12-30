import { createBdd } from 'playwright-bdd';

const { Given } = createBdd();

Given('a step', ({}) => {});

Given('I log {string}', async ({}, value: string) => {
  process.stdout.write(`${value}\n`);
});
