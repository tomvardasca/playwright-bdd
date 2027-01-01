/**
 * Maps visible result attachments to test steps and hooks using step.attachments.
 * Traverses nested steps and matches attachments by reference, so duplicate names
 * and merged reports preserve ownership. Hook traversal stops at nested hooks.
 * Assigned attachments are removed from the pending list; remaining attachments,
 * including stdout/stderr, are mapped when mapUnprocessedAttachments is called.
 */
import * as pw from '@playwright/test/reporter';
import { walkSteps } from './pwStepUtils';
import { PwAttachment } from '../../../playwright/types.js';
import { stripAnsiEscapes } from '../../../utils/stripAnsiEscapes.js';
import { toBoolean } from '../../../utils';
import { isHookCandidate } from './TestCaseRunHooks';

export class AttachmentMapper {
  private allAttachments: (PwAttachment | undefined)[];
  private next = 0;
  private positions?: Map<PwAttachment, number | number[]>;
  private stepAttachments = new Map<pw.TestStep, PwAttachment[]>();

  constructor(private result: pw.TestResult) {
    // Playwright hides "_" prefixed attachments, we do the same.
    // See: https://github.com/microsoft/playwright/pull/35044
    const visibleAttachments = this.result.attachments.filter((a) => !a.name.startsWith('_'));

    this.allAttachments = [
      ...visibleAttachments, // prettier-ignore
      ...this.getStdioAttachments(),
    ];
  }

  private getStdioAttachments() {
    return [
      stdioAsAttachment(this.result, 'stdout'),
      stdioAsAttachment(this.result, 'stderr'),
    ].filter(toBoolean);
  }

  getStepAttachments(pwStep: pw.TestStep) {
    return this.stepAttachments.get(pwStep) || [];
  }

  populateStepAttachments(pwStep: pw.TestStep, { fromHook = false } = {}) {
    const assigned: PwAttachment[] = [];
    this.stepAttachments.set(pwStep, assigned);
    if (!this.hasUnprocessedAttachments()) return assigned;

    const nestedSteps = fromHook
      ? [
          pwStep,
          // for hooks stop on nested potential hook candidates, as they show attachments themselves
          // bg steps will be also filtered out
          ...walkSteps(pwStep.steps, (pwStep) => !isHookCandidate(pwStep)),
        ]
      : walkSteps(pwStep);

    for (const step of nestedSteps) {
      this.assignAttachments(step, assigned);
    }
    return assigned;
  }

  hasUnprocessedAttachments() {
    return this.next < this.allAttachments.length;
  }

  mapUnprocessedAttachments(pwStep: pw.TestStep) {
    const existing = this.getStepAttachments(pwStep);
    const remaining = this.allAttachments.slice(this.next).filter(toBoolean);
    this.stepAttachments.set(pwStep, existing.concat(remaining));
    this.allAttachments.length = 0;
    this.positions = undefined;
    this.next = 0;
  }

  private assignAttachments(step: pw.TestStep, assigned: PwAttachment[]) {
    for (const attachment of step.attachments) {
      if (this.takeAttachment(attachment)) assigned.push(attachment);
    }
  }

  private takeAttachment(attachment: PwAttachment) {
    if (!attachment || !this.hasUnprocessedAttachments()) return false;
    // Usually steps claim attachments in result order. Advance without shifting the array.
    if (!this.positions && this.allAttachments[this.next] === attachment) {
      this.next++;
      return true;
    }

    return this.takeIndexedAttachment(attachment);
  }

  private takeIndexedAttachment(attachment: PwAttachment) {
    // Hooks and nested steps can claim attachments out of order. Index by reference
    // and pop the earliest occurrence, even if a reference appears more than once.
    this.positions ??= this.indexRemaining();
    const index = this.popIndex(attachment, this.positions);
    if (index === undefined) return false;
    this.allAttachments[index] = undefined;
    while (this.hasUnprocessedAttachments() && !this.allAttachments[this.next]) this.next++;
    return true;
  }

  private popIndex(attachment: PwAttachment, positions: Map<PwAttachment, number | number[]>) {
    const value = positions.get(attachment);
    if (typeof value !== 'number') return value?.pop();
    positions.delete(attachment);
    return value;
  }

  private indexRemaining() {
    const positions = new Map<PwAttachment, number | number[]>();
    for (let i = this.allAttachments.length - 1; i >= this.next; i--) {
      const attachment = this.allAttachments[i]!;
      const value = positions.get(attachment);
      if (value === undefined) positions.set(attachment, i);
      else if (typeof value === 'number') positions.set(attachment, [value, i]);
      else value.push(i);
    }
    return positions;
  }
}

function stdioAsAttachment(result: pw.TestResult, name: 'stdout' | 'stderr') {
  if (!result[name]?.length) return;

  const body = result[name]
    // data can be buffer
    .map((data) => (typeof data === 'string' ? data : data?.toString('utf8')))
    .filter(Boolean)
    .map((str) => stripAnsiEscapes(str))
    .join('');

  // Chunks can be empty, e.g. Node's execFileSync writes the child's stderr even when there is none.
  // No output means no attachment.
  if (!body) return;

  return {
    name,
    // Attach stdout / stderr as text/x.cucumber.log+plain instead of text/plain,
    // because Cucumber HTML report has pretty formatting for that.
    // See: https://github.com/vitalets/playwright-bdd/issues/239#issuecomment-2451423020
    contentType: 'text/x.cucumber.log+plain',
    body: Buffer.from(body),
  };
}
