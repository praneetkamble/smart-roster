import fs from 'node:fs';
import { test, expect, go, errorsCount, cell } from './fixtures';

test('publish is blocked until every must-fix issue is resolved', async ({ app: page }) => {
  await expect(page.getByTestId('publish')).toBeDisabled();
  await go(page, 'issues');
  await expect(page.getByTestId('sev-ERROR')).toContainText('(5)');
  // Manager decision: accept the first suggested cover for each Lumen Eyewear gap.
  await page.getByTestId('issue-search').fill('Lumen');
  for (let i = 4; i > 0; i--) {
    await expect(page.getByTestId('issue')).toHaveCount(i);
    await page.getByTestId('issue').first().getByTestId('apply-fix').first().click();
  }
  await expect(page.getByTestId('issue')).toHaveCount(0);
  await expect(page.getByTestId('errors')).toHaveText('1');
  // Fix the shift clash in the rule itself.
  await go(page, 'brands');
  await page.getByTestId('brand-b-petal').click();
  await page.getByTestId('start-ACC').fill('09:00');
  await page.getByTestId('end-ACC').fill('17:00');
  await go(page, 'roster');
  await expect(page.getByTestId('errors')).toHaveText('0');
  await expect(page.getByTestId('nav-errors')).toHaveText('0');
  await page.getByTestId('publish').click();
  await expect(page.getByTestId('status')).toHaveText('Published');
  await expect(page.getByTestId('publish')).toBeDisabled();
  await page.reload();
  await expect(page.getByTestId('status')).toHaveText('Published');
  // Any hand edit puts it back to draft.
  await cell(page, 'e-aarav', '2026-12-02').click();
  await page.getByTestId('set-WO').click();
  await expect(page.getByTestId('status')).toHaveText('Draft');
  await go(page, 'issues');
  await page.getByTestId('sev-ALL').click();
  await expect(page.getByTestId('issue').first()).toBeVisible();
});

test('apply safe fixes logs what it did and never adds errors', async ({ app: page }) => {
  const before = await errorsCount(page);
  await page.getByTestId('autofix').click();
  await expect(page.locator('.ledger-log')).toContainText(/safe fix/i);
  expect(await errorsCount(page)).toBeLessThanOrEqual(before);
});

test('change: single-resource brand owner is sick, backup takes over', async ({ app: page }) => {
  await go(page, 'change');
  await page.getByTestId('chg-emp').selectOption({ value: 'e-priya' });
  await page.getByTestId('chg-start').fill('2026-12-10');
  await page.getByTestId('chg-end').fill('2026-12-10');
  await page.getByTestId('chg-apply').click();
  const impact = page.getByTestId('impact');
  await expect(impact).toContainText('Priya Nair');
  await expect(impact.locator('tr.row-bad')).not.toHaveCount(0);
  await expect(impact).toContainText(/new must-fix/);
  await page.getByTestId('chg-fix').click();
  await expect(impact.locator('tr.row-bad')).toHaveCount(0);
  await expect(impact).toContainText('Every minimum is met');
  await expect(impact).toContainText('Kabir Sethi');
  await go(page, 'roster');
  await expect(cell(page, 'e-priya', '2026-12-10')).toHaveAttribute('data-status', 'L');
  await expect(cell(page, 'e-kabir', '2026-12-10')).toHaveText(/^\+/);
});

test('change: one of three on a brand is out, cover is found', async ({ app: page }) => {
  await go(page, 'change');
  await page.getByTestId('chg-emp').selectOption({ value: 'e-sneha' });
  await page.getByTestId('chg-start').fill('2026-12-16');
  await page.getByTestId('chg-end').fill('2026-12-16');
  await page.getByTestId('chg-apply').click();
  const impact = page.getByTestId('impact');
  await expect(impact).toContainText('Sneha Joshi');
  await expect(impact).toContainText('Aarav Patil');
  if (await page.getByTestId('chg-fix').count()) await page.getByTestId('chg-fix').click();
  await expect(impact.locator('tr.row-bad')).toHaveCount(0);
});

test('change form validation', async ({ app: page }) => {
  await go(page, 'change');
  await page.getByTestId('chg-emp').selectOption({ value: 'e-riya' });
  await page.getByTestId('chg-start').fill('2026-12-14');
  await page.getByTestId('chg-end').fill('2026-12-14');
  await page.getByTestId('chg-apply').click();
  await expect(page.locator('.form-msg.err')).toContainText(/already/i);
  await page.getByTestId('chg-start').fill('2027-01-05');
  await page.getByTestId('chg-end').fill('2027-01-05');
  await page.getByTestId('chg-apply').click();
  await expect(page.locator('.form-msg.err')).toBeVisible();
  // A month without a roster cannot take a change
  await page.getByTestId('next-month').click();
  await expect(page.locator('main')).toContainText(/Generate/);
});

test('CSV export downloads the whole month', async ({ app: page }) => {
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByTestId('export').click()]);
  expect(dl.suggestedFilename()).toBe('roster-2026-12.csv');
  const text = fs.readFileSync((await dl.path())!, 'utf8');
  expect(text.charCodeAt(0)).toBe(0xfeff);
  const lines = text.replace(/^\ufeff/, '').trim().split(/\r?\n/);
  expect(lines.length).toBeGreaterThanOrEqual(33);
  expect(lines[0]).toContain('2026-12-31');
  expect(text).toContain('Nidhi Agarwal');
});

test('month switching: year boundary, February, leap year, persistence', async ({ app: page }) => {
  await page.getByTestId('next-month').click();
  await expect(page.getByTestId('month-name')).toHaveText('January 2027');
  await expect(page.getByTestId('no-roster')).toBeVisible();
  await page.getByTestId('generate').click();
  await expect(page.locator('[data-testid^="day-2027-01-"]')).toHaveCount(31);
  await expect(page.getByTestId('day-2027-01-01')).toHaveClass(/hol/);
  await expect(page.getByTestId('day-2027-01-26')).toHaveClass(/hol/);
  await page.getByTestId('next-month').click();
  await expect(page.getByTestId('month-name')).toHaveText('February 2027');
  await page.getByTestId('generate').click();
  await expect(page.locator('[data-testid^="day-2027-02-"]')).toHaveCount(28);
  await expect(page.getByTestId('day-2027-02-19')).toHaveClass(/hol/);
  await page.getByTestId('view-employee').click();
  await expect(page.locator('.cal-d')).toHaveCount(28);
  await page.reload();
  await expect(page.getByTestId('month-name')).toHaveText('February 2027');
  await expect(page.locator('[data-testid^="day-2027-02-"]')).toHaveCount(28);
  for (let i = 0; i < 12; i++) await page.getByTestId('next-month').click();
  await expect(page.getByTestId('month-name')).toHaveText('February 2028');
  await page.getByTestId('generate').click();
  await expect(page.locator('[data-testid^="day-2028-02-"]')).toHaveCount(29);
  for (let i = 0; i < 14; i++) await page.getByTestId('prev-month').click();
  await expect(page.getByTestId('month-name')).toHaveText('December 2026');
  await expect(page.locator('[data-testid^="day-2026-12-"]')).toHaveCount(31);
  await page.getByTestId('prev-month').click();
  await expect(page.getByTestId('month-name')).toHaveText('November 2026');
  await page.getByTestId('generate').click();
  await expect(page.locator('[data-testid^="day-2026-11-"]')).toHaveCount(30);
});

test('corrupt saved data falls back to the sample instead of crashing', async ({ app: page }) => {
  await page.evaluate(() => localStorage.setItem('smart-roster:v2', '{"broken":true'));
  await page.reload();
  await expect(page.getByTestId('errors')).toHaveText('5');
  await page.evaluate(() => localStorage.setItem('smart-roster:v2', JSON.stringify({ ds: null })));
  await page.reload();
  await expect(page.getByTestId('errors')).toHaveText('5');
});
