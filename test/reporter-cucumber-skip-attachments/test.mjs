import { test, expect, TestDir, execPlaywrightTest } from '../_helpers/index.mjs';

import { AttachmentMapper } from '../../dist/reporter/cucumber/messagesBuilder/AttachmentMapper.js';

const testDir = new TestDir(import.meta);

test(testDir.name, async () => {
  testDir.clearDir('actual-reports');
  execPlaywrightTest(testDir.name);

  checkMessagesNoAttachments();
  checkJsonNoAttachments();
  checkJsonFilteredAttachments();
  checkHtmlFilteredAttachments();
});

test(`${testDir.name} preserves ownership and order for repeated attachment references`, () => {
  const first = { name: 'log' };
  const second = { name: 'log' };
  const third = { name: 'log' };
  const hidden = { name: '_hidden' };
  const mapper = new AttachmentMapper({
    attachments: [first, second, first, hidden, third],
    stdout: [],
    stderr: [],
  });
  const step = { attachments: [hidden, third, first], steps: [] };
  const assigned = mapper.populateStepAttachments(step);
  expect(assigned).toHaveLength(2);
  expect(assigned[0]).toBe(third);
  expect(assigned[1]).toBe(first);
  const hook = {};
  mapper.mapUnprocessedAttachments(hook);
  const remaining = mapper.getStepAttachments(hook);
  expect(remaining).toHaveLength(2);
  expect(remaining[0]).toBe(second);
  expect(remaining[1]).toBe(first);
  expect(mapper.hasUnprocessedAttachments()).toBe(false);
});

function checkMessagesNoAttachments() {
  const report = testDir.getFileContents('actual-reports/no-attachments.ndjson');
  expect(report.includes('"fileName":"screenshot"')).toEqual(false);
  expect(report.includes('"fileName":"video"')).toEqual(false);
  expect(report.includes('"fileName":"trace"')).toEqual(false);
  expect(report.includes('"fileName":"ignored text"')).toEqual(false);
  expect(report.includes('"fileName":"regular text"')).toEqual(false);
}

function checkJsonNoAttachments() {
  const report = JSON.parse(testDir.getFileContents('actual-reports/no-attachments.json'));
  const scenario = report[0].elements[0];
  expect(scenario.steps[0].embeddings).toEqual(undefined);
  expect(scenario.steps[1].embeddings).toEqual(undefined);
  expect(scenario.steps[2].embeddings).toEqual(undefined);
}

function checkJsonFilteredAttachments() {
  const report = JSON.parse(testDir.getFileContents('actual-reports/filter-attachments.json'));
  const scenario = report[0].elements[0];
  expect(scenario.steps[0].embeddings[0].data).toBe(Buffer.from('foo').toString('base64'));
  expect(scenario.steps[1].embeddings).toEqual(undefined);
  expect(scenario.steps[2].embeddings).toEqual(undefined);
}

function checkHtmlFilteredAttachments() {
  const html = testDir.getFileContents('actual-reports/filter-attachments.html');
  expect(html.includes('"fileName":"screenshot"')).toEqual(false);
  expect(html.includes('"fileName":"video"')).toEqual(false);
  expect(html.includes('"fileName":"trace"')).toEqual(false);
  expect(html.includes('"fileName":"ignored text"')).toEqual(false);
  expect(html.includes('"fileName":"regular text"')).toEqual(true);
}
