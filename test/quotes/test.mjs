import { test, TestDir, expect, execPlaywrightTest } from '../_helpers/index.mjs';

const testDir = new TestDir(import.meta);

test(`${testDir.name}: escapes titles and arguments and keeps small tables inline`, () => {
  execPlaywrightTest(testDir.name, { env: { FEATURES: 'sample.feature' } });
  testDir.expectFileContains('.features-gen/single/sample.feature.spec.js', [
    `Given('step with dataTable', {"dataTable":`,
    `Given('step with docString', {"docString":`,
  ]);
});

test(`${testDir.name}: stores each distinct large table once and passes fresh values to steps`, () => {
  const spec = runTableFeature('data-tables');
  testDir.expectFileContainsCounts(spec, {
    'bddDataTable(0)': 4,
    'bddDataTable(1)': 2,
    '"dataTable":': 2,
  });
  testDir.expectFileContains(spec, [
    "await Given('a step 1', bddDataTable(0), { label });",
    "await And('a step 2', bddDataTable(1), { label });",
    "await And('a step with fixtures', null, { bddDataTables, JSON });",
  ]);
});

test(`${testDir.name}: stored tables preserve JavaScript escaping in every quote style`, async () => {
  const { DataTableArgs } = await import('../../dist/generate/dataTableArgs.js');
  const { jsStringWrap } = await import('../../dist/utils/jsStringWrap.js');
  // A UTF-8 feature file cannot contain isolated UTF-16 surrogates.
  const value = '\ud800/\udfff/\\ud800/🎲/\r\n/\u2028\u2029/\'"`/\\${name}/$$/$&';
  const argument = tableWithValue(value);

  for (const quotes of ['single', 'double', 'backtick']) {
    const tables = new DataTableArgs(quotes);
    tables.format(argument, false);
    const literal = jsStringWrap(JSON.stringify(argument), { quotes });
    expect(tables.render()).toContain(`  ${literal},`);
  }
});

test(`${testDir.name}: inline arguments stay on one source line`, async () => {
  const { DataTableArgs } = await import('../../dist/generate/dataTableArgs.js');
  const tables = new DataTableArgs('double');
  const value = 'a\u2028b\u2029c';
  const small = { dataTable: { rows: [{ cells: [{ value }] }] } };
  const docString = { docString: { content: value } };

  for (const [argument, inline] of [
    [small, false],
    [tableWithValue(value), true],
    [docString, false],
  ]) {
    const rendered = tables.format(argument, inline);
    expect(rendered).not.toMatch(/[\u2028\u2029]/);
    expect(JSON.parse(rendered)).toEqual(argument);
  }
});

test(`${testDir.name}: uses short keys for long tables and reuses alternating values`, async () => {
  const { DataTableArgs } = await import('../../dist/generate/dataTableArgs.js');
  const tables = new DataTableArgs('double');
  const shared = 'x'.repeat(8192);
  const inputs = ['A', 'B', 'C'].map((value) => tableWithValue(`${shared}${value}${shared}`));
  const expected = ['bddDataTable(0)', 'bddDataTable(1)', 'bddDataTable(2)'];

  const calls = [...inputs, ...inputs].map((arg) => tables.format(arg, false));
  expect(calls).toEqual([...expected, ...expected]);
  // Check the lookup bound directly so this regression test doesn't depend on CPU timing.
  for (const key of tables.indexes.keys()) expect(key.length).toBeLessThan(16_384);
});

test(`${testDir.name}: a fixture can have the same name as the table helper`, () => {
  const spec = runTableFeature('helper-fixture');
  testDir.expectFileNotContain(spec, 'bddDataTable(');
});

test(`${testDir.name}: an escaped fixture identifier can shadow the table helper`, async () => {
  const { hasDataTableHelperFixture } = await import('../../dist/generate/dataTableArgs.js');
  const steps = [{ fixtureNames: [String.raw`bddDataTabl\u0065`] }];
  expect(hasDataTableHelperFixture(steps)).toBe(true);
});

function runTableFeature(name) {
  const dir = 'features/data-tables';
  const feature = `${dir}/${name}.feature`;
  execPlaywrightTest(testDir.name, { env: { FEATURES: feature, STEPS: `${dir}/steps.ts` } });
  return `.features-gen/single/${feature}.spec.js`;
}

function tableWithValue(value) {
  const cells = ['1', '2', '3', '4', '5', '6', '7', value].map((value) => ({ value }));
  return { dataTable: { rows: [{ cells }] } };
}
