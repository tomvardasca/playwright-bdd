import { selectors, type Locator, type Page } from '@playwright/test';

let registration: Promise<void> | undefined;

/** Register once per worker, before its first page is created. */
export function registerNativeLabels() {
  return (registration ??= selectors.register('bddNativeLabel', createNativeLabelEngine, {
    contentScript: true,
  }));
}

/** Find controls by the exact text of an HTML label in the page's light DOM. */
export function getByNativeLabel(page: Page, text: string): Locator {
  return page.locator('bddNativeLabel=' + JSON.stringify(text));
}

// Playwright serializes this function and runs it in the browser's isolated world.
function createNativeLabelEngine() {
  function normalize(text: string) {
    return text.trim().replace(/\s+/g, ' ');
  }

  function queryAll(root: Document | Element | ShadowRoot, selector: string) {
    const expected = normalize(JSON.parse(selector));
    const controls = new Set<HTMLElement>();
    for (const label of root.querySelectorAll('label')) {
      if (normalize(label.textContent) !== expected) continue;
      const control = label.control;
      if (control && root.contains(control)) controls.add(control);
    }
    // Multiple labels can name one control, and label order can differ from control order.
    return [...controls].sort((a, b) =>
      a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1,
    );
  }

  return {
    queryAll,
    query(root: Document | Element | ShadowRoot, selector: string) {
      return queryAll(root, selector)[0] ?? null;
    },
  };
}
