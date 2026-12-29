import {
  test,
  TestDir,
  execPlaywrightTest,
  execPlaywrightTestWithError,
  expect,
  playwrightVersion,
} from '../_helpers/index.mjs';
import { getJsonFromFile } from '../_helpers/reports/json.mjs';

const testDir = new TestDir(import.meta);

test.beforeEach(() => testDir.clearDir('actual-reports'));

test(`${testDir.name}: reports passed and failed scenarios`, () => {
  execPlaywrightTestWithError(testDir.name, '', { env: { FEATURES: 'features/sample.feature' } });

  testDir.assertJsonReport(
    `actual-reports/json-report.json`,
    `expected-reports/${getExpectedReportName()}`,
  );
});

test(`${testDir.name}: reports the source line of each repeated Examples tag`, () => {
  execPlaywrightTest(testDir.name, { env: { FEATURES: 'features/tag-locations@path.feature' } });

  const [feature] = getJsonFromFile(testDir.getAbsPath('actual-reports/json-report.json'));
  const inherited = [
    { name: '@feature', line: 1 },
    { name: '@rule' },
    { name: '@shared', line: 7 },
  ];
  const pathTag = { name: '@path', line: 1 };
  expect(feature.elements.map(({ name, tags }) => ({ name, tags }))).toEqual([
    {
      name: 'Scenario 1',
      tags: [...inherited, { name: '@shared', line: 11 }, { name: '@first', line: 12 }, pathTag],
    },
    {
      name: 'Scenario 2',
      tags: [...inherited, { name: '@shared', line: 17 }, { name: '@second', line: 18 }, pathTag],
    },
  ]);
});

function getExpectedReportName() {
  return playwrightVersion >= '1.59' ? 'json-report.json' : 'json-report-until-pw-1.59.json';
}
