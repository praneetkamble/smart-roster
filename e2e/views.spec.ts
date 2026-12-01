import { test, expect, go } from './fixtures';

test('every page renders from fresh state', async ({ app: page }) => {
  for (const id of ['issues', 'change', 'team', 'brands', 'leave', 'settings', 'roster']) {
    await go(page, id);
    await expect(page.locator('main h1, main h2').first()).toBeVisible();
  }
  await expect(page.getByTestId('nav-errors')).toHaveText('5');
  await expect(page.getByTestId('errors')).toHaveText('5');
  await expect(page.getByTestId('status')).toHaveText('Draft');
  await expect(page.getByTestId('publish')).toBeDisabled();
});

test('company view: health row, pod groups, day panel', async ({ app: page }) => {
  await expect(page.locator('[data-testid^="health-2026-12-"]')).toHaveCount(31);
  // Lumen Eyewear is short every Sunday: the health row is red there and green on a normal day.
  await expect(page.getByTestId('health-2026-12-06')).toHaveClass(/cv-zero/);
  await expect(page.getByTestId('health-2026-12-02')).toHaveClass(/cv-ok/);
  await expect(page.locator('.g-group')).toHaveCount(4);
  await expect(page.locator('[data-testid^="row-e-"]')).toHaveCount(32);
  await page.getByTestId('day-2026-12-25').click();
  const panel = page.getByTestId('day-panel');
  await expect(panel).toContainText('Christmas');
  await expect(panel.locator('.mini-ledger')).toContainText('working');
  await panel.getByRole('button', { name: 'Close' }).click();
  await expect(panel).toHaveCount(0);
  await page.getByTestId('health-2026-12-06').click();
  await expect(page.getByTestId('day-panel')).toContainText('Lumen Eyewear · CS');
  await expect(page.getByTestId('day-panel').locator('tr.row-bad')).toHaveCount(1);
});

test('pod view for every pod', async ({ app: page }) => {
  await page.getByTestId('view-pod').click();
  const opts = await page.getByTestId('pod-select').locator('option').allTextContents();
  expect(opts.length).toBe(4);
  for (const o of opts) {
    await page.getByTestId('pod-select').selectOption({ label: o });
    await expect(page.locator('.g-group').first()).toContainText(`${o} team`);
    expect(await page.locator('[data-testid^="cov-"]').count()).toBeGreaterThan(0);
  }
});

test('brand view for every brand', async ({ app: page }) => {
  await page.getByTestId('view-brand').click();
  const opts = await page.getByTestId('brand-select').locator('option').allTextContents();
  expect(opts.length).toBe(24);
  for (const o of opts) {
    await page.getByTestId('brand-select').selectOption({ label: o });
    await expect(page.locator('.brand-card h3').first()).toContainText(o);
    expect(await page.locator('.cv').count()).toBeGreaterThanOrEqual(31);
  }
  await page.getByTestId('brand-select').selectOption({ label: 'Lumen Eyewear' });
  await expect(page.getByTestId('cov-b-lumen|CS-2026-12-06')).toHaveText('0/1');
  await expect(page.getByTestId('cov-b-lumen|CS-2026-12-06')).toHaveClass(/cv-zero/);
  // Monsoon Threads needs 2 on CS for the 31 Dec override.
  await page.getByTestId('brand-select').selectOption({ label: 'Monsoon Threads' });
  await expect(page.getByTestId('cov-b-monsoon|CS-2026-12-31')).toContainText('/2');
  // NDR is Mon–Sat: closed on Sunday.
  await expect(page.getByTestId('cov-b-monsoon|NDR-2026-12-06')).toHaveText('–');
});

test('process view for every process', async ({ app: page }) => {
  await page.getByTestId('view-process').click();
  const opts = await page.getByTestId('process-select').locator('option').allTextContents();
  expect(opts.length).toBe(6);
  for (const o of opts) {
    await page.getByTestId('process-select').selectOption({ label: o });
    expect(await page.locator('[data-testid^="cov-"]').count()).toBeGreaterThan(0);
  }
});

test('employee view for every employee', async ({ app: page }) => {
  await page.getByTestId('view-employee').click();
  const opts = await page.getByTestId('emp-select').locator('option').allTextContents();
  expect(opts.length).toBe(32);
  for (const o of opts.slice(0, 32)) {
    await page.getByTestId('emp-select').selectOption({ label: o });
    await expect(page.locator('.emp-head h3')).toContainText(o);
    await expect(page.locator('.cal-d')).toHaveCount(31);
  }
  await page.getByTestId('emp-select').selectOption({ label: 'Riya Shah' });
  await expect(page.locator('.cal-d').filter({ hasText: /^14/ })).toContainText(/Leave/i);
});
