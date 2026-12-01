import { test, expect, go, cell } from './fixtures';

test('set a weekly off by hand, keep it on regenerate, then hand it back', async ({ app: page }) => {
  const c = cell(page, 'e-aarav', '2026-12-02');
  await expect(c).toHaveAttribute('data-status', 'W');
  await c.click();
  const panel = page.getByTestId('cell-panel');
  await expect(panel).toContainText('Aarav Patil');
  await panel.getByTestId('set-WO').click();
  await expect(c).toHaveAttribute('data-status', 'WO');
  await expect(c).toHaveClass(/locked/);
  await expect(page.locator('.ledger-log')).toContainText('Manual edit: Aarav Patil');
  await page.getByTestId('generate').click();
  await expect(c).toHaveAttribute('data-status', 'WO');
  await expect(page.locator('.ledger-log')).toContainText('manual edits kept');
  await c.click();
  await page.getByTestId('unlock').click();
  await expect(c).not.toHaveClass(/locked/);
  await page.getByTestId('generate').click();
  await expect(c).toHaveAttribute('data-status', 'W');
});

test('holiday off is only offered on a public holiday', async ({ app: page }) => {
  await cell(page, 'e-aarav', '2026-12-02').click();
  await expect(page.getByTestId('set-PH')).toBeDisabled();
  await cell(page, 'e-vikram', '2026-12-25').click();
  await expect(page.getByTestId('cell-panel')).toContainText('Christmas');
  await expect(page.getByTestId('set-PH')).toBeEnabled();
});

test('leave set on the grid creates a record; changing it back asks first', async ({ app: page }) => {
  const c = cell(page, 'e-imran', '2026-12-08');
  await c.click();
  await page.getByTestId('set-L').click();
  await expect(c).toHaveAttribute('data-status', 'L');
  await expect(page.getByTestId('cell-panel')).toContainText('On record');
  await go(page, 'leave');
  await expect(page.locator('main')).toContainText('Set from the roster');
  await go(page, 'roster');
  // Dismissing the confirm leaves everything as it was.
  page.once('dialog', (d) => d.dismiss());
  await c.click();
  await page.getByTestId('set-W').click();
  await expect(c).toHaveAttribute('data-status', 'L');
  page.once('dialog', (d) => d.accept());
  await page.getByTestId('set-W').click();
  await expect(c).toHaveAttribute('data-status', 'W');
  await go(page, 'leave');
  await expect(page.locator('main')).not.toContainText('Set from the roster');
});

test('cancelling one day of a multi-day leave splits the record', async ({ app: page }) => {
  // Sneha: 21–23 Dec leave.
  const c = cell(page, 'e-sneha', '2026-12-22');
  await expect(c).toHaveAttribute('data-status', 'L');
  page.once('dialog', (d) => d.accept());
  await c.click();
  await page.getByTestId('set-W').click();
  await expect(c).toHaveAttribute('data-status', 'W');
  await expect(cell(page, 'e-sneha', '2026-12-21')).toHaveAttribute('data-status', 'L');
  await expect(cell(page, 'e-sneha', '2026-12-23')).toHaveAttribute('data-status', 'L');
  await page.reload();
  await expect(c).toHaveAttribute('data-status', 'W');
  await page.getByTestId('generate').click();
  await expect(c).toHaveAttribute('data-status', 'W');
  await expect(cell(page, 'e-sneha', '2026-12-21')).toHaveAttribute('data-status', 'L');
});

test('comp-off set on the grid creates a record', async ({ app: page }) => {
  const c = cell(page, 'e-meera', '2026-12-09');
  await c.click();
  await page.getByTestId('set-CO').click();
  await expect(c).toHaveAttribute('data-status', 'CO');
  await go(page, 'leave');
  await expect(page.locator('main')).toContainText('Meera Pillai');
});

test('add and remove a cover', async ({ app: page }) => {
  const c = cell(page, 'e-kabir', '2026-12-02');
  await c.click();
  const before = (await c.innerText()).trim();
  await page.getByTestId('add-cover').first().click();
  await expect(c).toHaveAttribute('data-status', 'W');
  await expect(c).toHaveText(/^\+\d/);
  expect((await c.innerText()).trim()).not.toBe(before);
  await page.getByTestId('remove-cover').last().click();
  await expect(c).toHaveText(before);
});

test('edits survive a reload and month round-trip', async ({ app: page }) => {
  const c = cell(page, 'e-omkar', '2026-12-03');
  await c.click();
  await page.getByTestId('set-WO').click();
  await expect(c).toHaveAttribute('data-status', 'WO');
  await page.reload();
  await expect(c).toHaveAttribute('data-status', 'WO');
  await page.getByTestId('next-month').click();
  await expect(page.getByTestId('month-name')).toContainText('January 2027');
  await page.getByTestId('prev-month').click();
  await expect(c).toHaveAttribute('data-status', 'WO');
  // the side panel was closed by the month switch
  await expect(page.getByTestId('cell-panel')).toHaveCount(0);
});

test('employee view cells open the editor', async ({ app: page }) => {
  await page.getByTestId('view-employee').click();
  await page.getByTestId('emp-select').selectOption({ label: 'Nidhi Agarwal' });
  await expect(page.locator('.cal-d').nth(5)).toContainText('Weekly off');
  await page.locator('.cal-d').nth(5).click();
  await expect(page.getByTestId('cell-panel')).toContainText('Nidhi Agarwal');
  await page.getByTestId('set-W').click();
  await expect(page.locator('.cal-d').nth(5)).toContainText('Working');
});
