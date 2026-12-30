import type { Page } from '@playwright/test';

export class World {
  account = '';
  transfers: string[] = [];
  balances: Record<string, number> = {};

  constructor(public page?: Page) {}

  transfer(amount: number, from: string, to: string) {
    this.balances[from] -= amount;
    this.balances[to] += amount;
    this.transfers.push(`${from} to ${to}: ${amount} credits`);
  }

  get summary() {
    return [
      `Account ${this.account}`,
      `Transfers: ${this.transfers.length}`,
      `Available: ${this.balances.Current} credits`,
    ].join('\n');
  }

  statement(phase: string) {
    const balances = Object.entries(this.balances)
      .map(([wallet, credits]) => `<tr><th>${wallet}</th><td>${credits}</td></tr>`)
      .join('');
    const history = this.transfers
      .map((transfer) => `<li>${transfer}</li>`)
      .reverse()
      .join('');
    return `<!doctype html>
      <style>
        body { margin: 24px; font: 16px/1.5 sans-serif; background: #f1f5f9; color: #172554 }
        main { display: flex; gap: 24px }
        table { width: 220px; background: white; border-collapse: collapse }
        caption { padding: 8px; font-size: 15px; background: #155e75; color: white }
        th, td { padding: 6px 12px; text-align: left; border-bottom: 1px solid #cbd5e1 }
        td { text-align: right }
        ol { height: 264px; padding-left: 48px; overflow: auto; margin: 0 }
      </style>
      <h2>Account ${this.account}</h2>
      <main>
        <table><caption>Credits ${phase} · ${this.account}</caption>${balances}</table>
        <section>
          <strong>${this.transfers.length} transfers</strong>
          <ol reversed>${history}</ol>
        </section>
      </main>`;
  }
}
