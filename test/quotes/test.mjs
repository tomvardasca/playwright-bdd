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
    'bddDataTable(0)': 2,
    'bddDataTable(1)': 2,
    '"dataTable":': 2,
  });
  testDir.expectFileContains(spec, [
    "await Given('a step 1', bddDataTable(0), { label });",
    "await And('a step 2', bddDataTable(1), { label });",
  ]);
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
