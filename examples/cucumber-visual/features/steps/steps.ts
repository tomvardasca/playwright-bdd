import { expect } from '@playwright/test';
import type { DataTable } from 'playwright-bdd';
import { Given, When, Then } from './fixtures';

Given('account {string} has {int} previous transfers', function (account: string, count: number) {
  this.account = account;
  this.transfers = Array.from({ length: count }, (_, i) => `Archived transfer ${i + 1}`);
});

Given('the opening balances are:', function (table: DataTable) {
  for (const [wallet, credits] of Object.entries(table.rowsHash())) {
    this.balances[wallet] = Number(credits);
  }
});

When(
  'I transfer {int} from {string} to {string}',
  function (amount: number, from: string, to: string) {
    this.transfer(amount, from, to);
  },
);

Then('the {string} balances are:', async function (phase: string, table: DataTable) {
  const balances = Object.entries(this.balances).map(([wallet, credits]) => ({
    Wallet: wallet,
    Credits: String(credits),
  }));
  expect(balances).toEqual(table.hashes());

  const { page } = this;
  if (!page) return;
  await page.setContent(this.statement(phase));
  await expect(page.getByRole('listitem')).toHaveCount(this.transfers.length);
  await expect(page).toHaveScreenshot(`${this.account}-${phase}-page.png`);
  if (process.env.BDD_MODE === 'mismatch') {
    await page.addStyleTag({ content: 'caption { background: red }' });
  }
  await expect(page.getByRole('table')).toHaveScreenshot(`${this.account}-${phase}-table.png`);
});

Then('the statement summary is:', function (summary: string) {
  expect(this.summary).toBe(summary);
});
