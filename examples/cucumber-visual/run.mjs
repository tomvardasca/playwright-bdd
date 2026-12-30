import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';

const logger = console;
const [mode, input] = process.argv.slice(2);
const reuse = mode === 'match' || mode === 'mismatch';
const dir = reuse ? existingRun(input) : createRun(input);
logger.log(`Workload: ${dir}`);

if (!reuse) run('bddgen');
if (mode === 'test' || mode === 'golden') {
  run('playwright test --quiet --update-snapshots=all');
  logger.log(`Repeat with: npm run match -- ${basename(dir)}`);
}
if (mode !== 'golden') {
  run('playwright test --quiet --update-snapshots=none --max-failures=1');
}

function createRun(input) {
  const rows = Number(input ?? 4);
  if (!Number.isSafeInteger(rows) || rows < 1) throw new Error('Expected a positive row count.');
  mkdirSync('.cache', { recursive: true });
  const dir = mkdtempSync(mode === 'nonvisual' ? '.cache/data-' : '.cache/run-');
  writeFeatures(dir, rows);
  return dir;
}

function existingRun(id) {
  if (!/^run-[a-zA-Z0-9]{6}$/.test(id) || !existsSync(`.cache/${id}/goldens`)) {
    throw new Error('Provide the run ID from npm run golden.');
  }
  return `.cache/${id}`;
}

function writeFeatures(dir, count) {
  const template = readFileSync('features/accounts.feature', 'utf8');
  const [outline, examples] = template.split('Examples:');
  const [header, ...rows] = examples.trim().split(/\r?\n/);
  // Cycle through the four seed rows, keeping account names and snapshot paths unique.
  const cases = Array.from({ length: count }, (_, i) =>
    rows[i % rows.length].replace(/-\d+/, `-${i + 1}`),
  );
  // Keep Playwright from loading a single multi-megabyte spec for thousands of rows.
  const rowsPerFile = 100;
  for (let start = 0; start < count; start += rowsPerFile) {
    const batch = cases.slice(start, start + rowsPerFile);
    const file = start ? `accounts-${start + 1}.feature` : 'accounts.feature';
    writeFileSync(`${dir}/${file}`, `${outline}Examples:\n      ${header}\n${batch.join('\n')}\n`);
  }
}

function run(command) {
  const env = { ...process.env, BDD_RUN: dir, BDD_MODE: mode };
  if (command !== 'bddgen') env.BDD_RESULTS = mkdtempSync(`${dir}/results-`);
  const start = performance.now();
  const { status, error } = spawnSync(command, {
    stdio: 'inherit',
    shell: true,
    env,
  });
  logger.log(`${command} took ${Math.round(performance.now() - start)} ms`);
  if (error) throw error;
  if (status !== 0) process.exit(status ?? 1);
}
