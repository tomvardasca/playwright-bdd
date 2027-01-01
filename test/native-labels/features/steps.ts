import { expect } from '@playwright/test';
import { createBdd, getByNativeLabel, registerNativeLabels } from 'playwright-bdd';

const { BeforeWorker, Given } = createBdd();

BeforeWorker(async () => {
  await Promise.all([registerNativeLabels(), registerNativeLabels()]);
});

Given('a field with an explicit label', async ({ page }) => {
  await page.setContent(`<label for="a">A <span>"quoted"</span> &gt;&gt; label</label>
    <input id="a" aria-label="Other"><input id="b">`);
  const field = getByNativeLabel(page, 'A "quoted" >> label');
  await field.fill('first');
  await expect(page.getByLabel('Other')).toHaveValue('first');
  await expect(getByNativeLabel(page, 'Other')).toHaveCount(0);
  await page.locator('label').evaluate((label) => label.setAttribute('for', 'b'));
  await field.fill('second');
  await expect(page.locator('#b')).toHaveValue('second');
  await expect(page.locator('#a')).toHaveValue('first');
});

Given('fields with matching labels', async ({ page }) => {
  await page.setContent(`<label for="b">Name</label>
    <label>Name <input id="a"></label><label for="a">Name</label><input id="b">
    <label for="missing">Name</label><label>Name<input type="hidden"></label>`);
  const fields = getByNativeLabel(page, ' Name ');
  await expect(fields).toHaveCount(2);
  await expect(fields.first()).toHaveId('a');
  await expect(fields.last()).toHaveId('b');
  await expect(getByNativeLabel(page, 'Nam')).toHaveCount(0);
  await expect(getByNativeLabel(page, 'name')).toHaveCount(0);
  await expect(fields.fill('invalid')).rejects.toThrow(/strict mode violation/);
});
