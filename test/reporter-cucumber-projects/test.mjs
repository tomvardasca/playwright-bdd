import {
  test,
  expect,
  TestDir,
  execPlaywrightTestWithError,
  playwrightVersion,
} from '../_helpers/index.mjs';

const testDir = new TestDir(import.meta);

test(testDir.name, async () => {
  execPlaywrightTestWithError(testDir.name);

  assertMessagesReport();
  assertJsonReport();
  await assertJunitReport();
});

test(`${testDir.name} keeps the first document for a repeated URI in each project`, async () => {
  const { GherkinDocuments } =
    await import('../../dist/reporter/cucumber/messagesBuilder/GherkinDocuments.js');
  const documents = new GherkinDocuments();
  const project = { projectName: 'one' };
  const otherProject = { projectName: 'two' };
  const feature = { uri: 'sample.feature', pickles: [] };

  documents.addGherkinDocumentToProject(project, feature);
  const first = documents.getDocumentsForProject(project).get(feature.uri);
  documents.addGherkinDocumentToProject(project, feature);
  documents.addGherkinDocumentToProject(otherProject, feature);

  const other = documents.getDocumentsForProject(otherProject).get(feature.uri);
  expect(first).toEqual(feature);
  expect(documents.getDocumentsForProject(project).get(feature.uri)).toBe(first);
  expect(other).toEqual(feature);
  expect(other).not.toBe(first);
});

function assertMessagesReport() {
  const expectedReport =
    playwrightVersion >= '1.59' ? 'messages.ndjson' : 'messages-until-pw-1.59.ndjson';
  testDir.assertMessagesReport(
    `actual-reports/messages.ndjson`,
    `expected-reports/${expectedReport}`,
  );
}

function assertJsonReport() {
  const expectedReport =
    playwrightVersion >= '1.59' ? 'json-report.json' : 'json-report-until-pw-1.59.json';
  testDir.assertJsonReport(`actual-reports/report.json`, `expected-reports/${expectedReport}`);
}

async function assertJunitReport() {
  await testDir.assertJunitReport(`actual-reports/report.xml`, `expected-reports/junit-report.xml`);
  await testDir.assertJunitReport(
    `actual-reports/report-playwright.xml`,
    `expected-reports/junit-report-playwright.xml`,
  );
}
