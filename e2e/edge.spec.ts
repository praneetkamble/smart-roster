import { test, expect, go, errorsCount, acceptDialogs, cell } from './fixtures';

test('removing the employee whose day is open in the editor does not crash', async ({ app: page }) => {
  acceptDialogs(page);
  await cell(page, 'e-nidhi', '2026-12-02').click();
  await expect(page.getByTestId('cell-panel')).toBeVisible();
  await go(page, 'team');
  await page.getByTestId('emp-table').locator('tr', { hasText: 'Nidhi Agarwal' }).getByTestId('remove-emp').click();
  await go(page, 'roster');
  await expect(page.getByTestId('cell-panel')).toHaveCount(0);
  await page.getByTestId('view-employee').click();
  await expect(page.getByTestId('emp-select').locator('option', { hasText: 'Nidhi' })).toHaveCount(0);
  await go(page, 'issues');
  await page.getByTestId('issue-search').fill('Lumen');
  await expect(page.getByTestId('issue').first()).toContainText(/No one assigned/);
});

test('a deactivated backup no longer counts as cover', async ({ app: page }) => {
  // Kabir covers Saffron Leaf when Priya is off; after deactivating him those days become gaps.
  const before = await errorsCount(page);
  await go(page, 'team');
  await page.getByTestId('emp-table').locator('tr', { hasText: 'Kabir Sethi' }).getByTestId('edit-emp').click();
  await page.getByTestId('emp-active').uncheck();
  await page.getByTestId('emp-save').click();
  await go(page, 'roster');
  expect(await errorsCount(page)).toBeGreaterThan(before);
  await expect(page.getByTestId('row-e-kabir')).toHaveCount(0);
  await page.getByTestId('generate').click();
  await expect(page.getByTestId('stale')).toHaveCount(0);
});

test('deleting the brand shown in brand view falls back to another brand', async ({ app: page }) => {
  acceptDialogs(page);
  await page.getByTestId('view-brand').click();
  await page.getByTestId('brand-select').selectOption({ label: 'Lumen Eyewear' });
  await go(page, 'brands');
  await page.locator('.brand-list button', { hasText: 'Lumen Eyewear' }).click();
  await page.getByTestId('remove-brand').click();
  await go(page, 'roster');
  await page.getByTestId('view-brand').click();
  await expect(page.locator('.brand-card h3')).toBeVisible();
  await expect(page.getByTestId('brand-select').locator('option')).toHaveCount(23);
  // all Lumen gaps are gone with the brand
  await expect(page.getByTestId('errors')).toHaveText('1');
});

test('removing a holiday flags the stale PH days until regenerated', async ({ app: page }) => {
  await go(page, 'leave');
  await page.locator('.list li', { hasText: 'Christmas' }).getByTestId('remove-hol').click();
  await go(page, 'roster');
  await expect(page.getByTestId('stale')).toBeVisible();
  expect(await errorsCount(page)).toBeGreaterThan(5);
  await page.getByTestId('generate').click();
  await expect(page.getByTestId('day-2026-12-25')).not.toHaveClass(/hol/);
  await expect(page.getByTestId('errors')).toHaveText('5');
});

test('issue list pages long lists and filters by severity', async ({ app: page }) => {
  await go(page, 'issues');
  await page.getByTestId('sev-ALL').click();
  const total = Number((await page.getByTestId('sev-ALL').innerText()).match(/\d+/)![0]);
  if (total > 40) {
    await expect(page.getByTestId('issue')).toHaveCount(40);
    await page.getByTestId('more-issues').click();
  }
  await expect(page.getByTestId('issue')).toHaveCount(total);
  await page.getByTestId('sev-WARNING').click();
  await expect(page.locator('.issue.sev-error')).toHaveCount(0);
  await page.getByTestId('issue-search').fill('zzzz-nothing');
  await expect(page.locator('main')).toContainText('Nothing matches');
});

test('rename with Escape reverts, blank names are refused', async ({ app: page }) => {
  await go(page, 'brands');
  const name = page.getByTestId('brand-name');
  await name.fill('Something else');
  await name.press('Escape');
  await expect(name).toHaveValue('Monsoon Threads');
  await name.fill('   ');
  await name.press('Enter');
  await expect(page.locator('.field-err')).toContainText('empty');
  await name.fill('Saffron leaf');
  await name.press('Enter');
  await expect(page.locator('.field-err')).toContainText('Another brand');
  await go(page, 'roster');
  await page.getByTestId('view-brand').click();
  await expect(page.getByTestId('brand-select').locator('option', { hasText: 'Monsoon Threads' })).toHaveCount(1);
});

test('coverage cell opens the day panel; regenerating twice is stable', async ({ app: page }) => {
  await page.getByTestId('view-brand').click();
  await page.getByTestId('cov-b-monsoon|CS-2026-12-31').click();
  await expect(page.getByTestId('day-panel')).toContainText('31');
  await page.getByTestId('generate').click();
  const a = await page.locator('[data-testid^="cell-"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-status')).join(''));
  await page.getByTestId('generate').click();
  const b = await page.locator('[data-testid^="cell-"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-status')).join(''));
  expect(b).toBe(a);
});

test('rapid edits across fields all land (no lost updates)', async ({ app: page }) => {
  await go(page, 'brands');
  await page.getByTestId('min-CS').fill('3');
  // Click another control straight away: the blur-commit and the click happen together.
  await page.getByTestId('add-rule-RET').click();
  await expect(page.getByTestId('rule-RET')).toBeVisible();
  await expect(page.getByTestId('min-CS')).toHaveValue('3');
  await page.reload();
  await expect(page.getByTestId('min-CS')).toHaveValue('3');
  await expect(page.getByTestId('rule-RET')).toBeVisible();
});
