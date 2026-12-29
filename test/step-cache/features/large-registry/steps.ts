import { expect } from '@playwright/test';
import { createBdd, defineParameterType } from 'playwright-bdd';
import { trackMatchCalls } from '../track-match-calls';

const { Given, When } = createBdd();

trackMatchCalls();

Given('a step', ({}) => {});
for (let i = 0; i < 100; i++) {
  const bddExpr = i % 2 === 0;
  Given(`a step ${i} of {int}`, { bddExpr }, ({}, count: number) => expect(count).toBe(i + 1));
}

Given(String.raw`a\/b \(step\) {int}`, ({}, n: number) => expect(n).toBe(1));
Given('a red/blue step', ({}) => {});
Given('one (more )step', ({}) => {});
Given('{int} steps', ({}, n: number) => expect(n).toBe(2));
Given(/^first$|^SECOND$/i, ({}) => {});

Given('a [short/long] step', { bddExpr: true }, ({}) => {});
Given('a block:body{DocString}', { bddExpr: true }, ({}, body) => expect(body).toBe('text'));
Given('a block:table{DataTable}', { bddExpr: true }, ({}, table) => {
  expect(table.raw()).toEqual([['value']]);
});

Given('an extra step', ({}) => {});
Given(/^an extra step$/, ({}) => {});
Given('an {word} step', ({}) => {});
Given('an extra step', ({}) => {});

// Cucumber compiles this as /^a (inside)|(?:outside)$/, so "outside" needs no prefix.
defineParameterType({ name: 'fragment', regexp: 'inside)|(?:outside', useForSnippets: false });
Given('a {fragment}', ({}) => {});

Given('a scoped step', { tags: '@special' }, ({ $tags }) => expect($tags).toContain('@special'));
Given('a scoped {word}', ({ $tags }) => expect($tags).not.toContain('@special'));
When(/^a scoped step$/, ({}) => {});
