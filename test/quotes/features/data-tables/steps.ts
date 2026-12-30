import { expect } from '@playwright/test';
import { createBdd, DataTable, test as base } from 'playwright-bdd';

export const test = base.extend<{
  label: string;
  bddDataTable: string;
  bddDataTables: string;
  JSON: string;
}>({
  label: 'id',
  bddDataTable: 'fixture',
  bddDataTables: 'tables fixture',
  JSON: 'JSON fixture',
  Given: async ({ Given }, use) => {
    await use(async (text, argument, fixtures) => {
      await Given(text, argument, fixtures);
      // The Cucumber DataTable copies cell values, so mutate the original argument separately.
      if (argument?.dataTable) argument.dataTable.rows[0].cells[0].value = 'changed';
    });
  },
});

const { Given, BeforeStep, AfterStep } = createBdd(test);

BeforeStep(({ $step }) => {
  if ($step.dataTable) expect($step.dataTable.raw()[0][0]).toBe('id');
});

Given('a step {int}', ({ $step, label }, id: number, table: DataTable) => {
  expect($step.dataTable).toBe(table);
  const rows = table.raw();
  expect(rows).toEqual([
    [label, 'quotes', 'symbols', 'escaped'],
    [String(id), '\'"`', id === 1 ? '$$ $& ${name}' : "$1 $' $`", 'α|β\n☃\\🎲'],
  ]);
  rows[0][0] = 'changed';
});

AfterStep(({ $step }) => {
  if ($step.dataTable) expect($step.dataTable.raw()[0][0]).toBe('changed');
});

Given('another step', ({ bddDataTable }) => {
  expect(bddDataTable).toBe('fixture');
});

Given('a step with fixtures', ({ bddDataTables, JSON }) => {
  expect(bddDataTables).toBe('tables fixture');
  expect(JSON).toBe('JSON fixture');
});
