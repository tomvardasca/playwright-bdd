import { test, createBdd, type BddTestFixtures } from 'playwright-bdd';
import { expect, TestInfo } from '@playwright/test';

type World = { testInfo: TestInfo; data: BddTestFixtures['$bddTestData'] };

export const testWithWorld = test.extend<{ world: World }>({
  world: ({ $bddFileData, $bddTestData, $tags }, use, testInfo) => {
    expect($bddFileData).toContain($bddTestData);
    expect($bddTestData?.tags).toBe($tags);
    expect(new Set($bddFileData.map((row) => row.tags)).size).toBe($bddFileData.length);
    return use({ testInfo, data: $bddTestData });
  },
});

const { Given, BeforeAll } = createBdd(testWithWorld, { worldFixture: 'world' });

BeforeAll({ name: 'setup all' }, async function () {
  // no-op: just needs to appear in the report
});

Given('a step that passes', function () {
  // no-op
});

Given(/^a step with (.+)$/s, function (value: string) {
  expect(this.data?.steps[0].textWithKeyword).toBe(`Given a step with ${value}`);
});

Given('a step that passes the second time', function () {
  if (this.testInfo.retry < 1) {
    throw new Error('Failing on first attempt');
  }
});
