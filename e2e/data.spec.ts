import { test, expect, go, errorsCount, acceptDialogs, cell } from './fixtures';

test('employees: add, validate, edit, deactivate, remove an assigned person', async ({ app: page }) => {
  acceptDialogs(page);
  await go(page, 'team');
  const table = page.getByTestId('emp-table');
  await expect(table.locator('tbody tr')).toHaveCount(32);
  await page.getByTestId('add-emp').click();
  await page.getByTestId('emp-save').click();
  await expect(page.locator('.form-msg.err')).toBeVisible();
  await page.getByTestId('emp-name').fill('  aarav   PATIL ');
  await page.getByTestId('emp-save').click();
  await expect(page.locator('.form-msg.err')).toContainText(/already/i);
  await page.getByTestId('emp-name').fill('Test Person');
  await page.getByTestId('emp-pod').selectOption({ label: 'Pod Beta' });
  await page.getByTestId('emp-save').click();
  await expect(table.locator('tbody tr')).toHaveCount(33);
  await expect(table).toContainText('Test Person');
  // Regenerate: the new person (no assignments) still gets a row with weekly offs.
  await go(page, 'roster');
  await expect(page.getByTestId('stale')).toBeVisible();
  await page.getByTestId('generate').click();
  await expect(page.getByTestId('stale')).toHaveCount(0);
  await expect(page.locator('[data-testid^="row-"]')).toHaveCount(33);
  await page.getByRole('button', { name: /Test Person/ }).first().click();
  // edit + rename
  await go(page, 'team');
  await table.locator('tr', { hasText: 'Test Person' }).getByTestId('edit-emp').click();
  await page.getByTestId('emp-name').fill('Test Person Two');
  await page.getByTestId('emp-active').uncheck();
  await page.getByTestId('emp-save').click();
  await expect(table).toContainText('Test Person Two');
  await go(page, 'roster');
  await expect(page.locator('[data-testid^="row-"]')).toHaveCount(32);
  // remove Priya (owns all of Saffron Leaf): her gaps appear, nothing crashes.
  const before = await errorsCount(page);
  await go(page, 'team');
  await table.locator('tr', { hasText: 'Priya Nair' }).getByTestId('remove-emp').click();
  await expect(table).not.toContainText('Priya Nair');
  await go(page, 'roster');
  await expect(page.getByTestId('row-e-priya')).toHaveCount(0);
  expect(await errorsCount(page)).toBeGreaterThan(before);
  await go(page, 'issues');
  await page.getByTestId('issue-search').fill('Saffron');
  await expect(page.getByTestId('issue').first()).toBeVisible();
  await page.reload();
  await go(page, 'roster');
  await expect(page.getByTestId('row-e-priya')).toHaveCount(0);
});

test('pods: add, duplicate, rename, lead, remove empty', async ({ app: page }) => {
  await go(page, 'team');
  await expect(page.getByTestId('pod-card')).toHaveCount(4);
  await page.getByTestId('pod-name').fill('pod alpha');
  await page.getByTestId('add-pod').click();
  await expect(page.locator('.form-msg.err')).toBeVisible();
  await page.getByTestId('pod-name').fill('Pod Epsilon');
  await page.getByTestId('add-pod').click();
  await expect(page.getByTestId('pod-card')).toHaveCount(5);
  const card = page.getByTestId('pod-card').nth(4);
  await card.locator('input').first().fill('Pod Zeta');
  await card.locator('input').first().press('Enter');
  await expect(card.locator('input').first()).toHaveValue('Pod Zeta');
  await card.getByTestId('remove-pod').click();
  await expect(page.getByTestId('pod-card')).toHaveCount(4);
  // change a lead
  const alpha = page.getByTestId('pod-card').first();
  await alpha.getByTestId('pod-lead').selectOption({ label: 'Vikram Pawar' });
  await go(page, 'roster');
  await expect(page.locator('.g-group').first()).toContainText('Vikram Pawar');
});

test('brands, rules, overrides, assignments, processes', async ({ app: page }) => {
  acceptDialogs(page);
  await go(page, 'brands');
  await page.getByTestId('new-brand').fill('monsoon threads');
  await page.getByTestId('add-brand').click();
  await expect(page.locator('.form-msg.err', { hasText: /already exists/ })).toBeVisible();
  await page.getByTestId('new-brand').fill('Orbit Tea');
  await page.getByTestId('add-brand').click();
  await expect(page.getByTestId('brand-name')).toHaveValue('Orbit Tea');
  // brand with a rule but nobody assigned → NO_ASSIGNEE plus red coverage
  await page.getByTestId('add-rule-CS').click();
  await expect(page.getByTestId('rule-CS')).toBeVisible();
  await go(page, 'issues');
  await page.getByTestId('issue-search').fill('Orbit Tea');
  await expect(page.getByTestId('issue').first()).toContainText(/No one assigned/i);
  await go(page, 'roster');
  await page.getByTestId('view-brand').click();
  await page.getByTestId('brand-select').selectOption({ label: 'Orbit Tea' });
  await expect(page.locator('[data-testid^="cov-"]').filter({ hasText: '0/1' }).first()).toHaveClass(/cv-zero/);
  // min 0 → nothing required (the brand page remembers the open brand)
  await go(page, 'brands');
  await expect(page.getByTestId('brand-name')).toHaveValue('Orbit Tea');
  await page.getByTestId('brand-name').fill('Orbit Tea Co');
  await page.getByTestId('brand-name').press('Enter');
  await page.getByTestId('min-CS').fill('0');
  await page.getByTestId('min-CS').press('Enter');
  await go(page, 'issues');
  await page.getByTestId('issue-search').fill('Orbit');
  await expect(page.getByTestId('issue')).toHaveCount(0);
  // invalid hours → INVALID_RULE
  await go(page, 'brands');
  await page.getByTestId('min-CS').fill('-4');
  await page.getByTestId('min-CS').press('Enter');
  await expect(page.getByTestId('min-CS')).toHaveValue('0');
  await page.getByTestId('min-CS').fill('1');
  await page.getByTestId('min-CS').press('Enter');
  await page.getByTestId('start-CS').fill('20:00');
  await page.getByTestId('end-CS').fill('09:00');
  await go(page, 'issues');
  await page.getByTestId('issue-search').fill('Orbit');
  await expect(page.locator('main')).toContainText(/Invalid rule/i);
  await go(page, 'brands');
  await page.getByTestId('end-CS').fill('22:00');
  // date override
  await page.getByTestId('ovr-CS').click();
  await page.locator('.override-add input[type=date]').fill('2026-12-15');
  await page.locator('.override-add button', { hasText: /add/i }).first().click();
  await expect(page.getByTestId('rule-CS')).toContainText('2026-12-15');
  // assignment + duplicate block
  await page.getByTestId('asg-emp').selectOption({ label: 'Yash Thakur' });
  await page.getByTestId('asg-proc').selectOption('CS');
  await page.getByTestId('asg-add').click();
  await expect(page.getByTestId('asg-row')).toHaveCount(1);
  await page.getByTestId('asg-add').click();
  await expect(page.locator('.form-msg.err', { hasText: /already/ })).toBeVisible();
  // processes
  await page.getByTestId('proc-code').fill('x');
  await page.getByTestId('proc-name').fill('Bad');
  await page.getByTestId('add-proc').click();
  await expect(page.locator('.form-msg.err', { hasText: /2–6/ })).toBeVisible();
  await page.getByTestId('proc-code').fill('CS');
  await page.getByTestId('add-proc').click();
  await expect(page.locator('.form-msg.err', { hasText: /already exists/ })).toBeVisible();
  await page.getByTestId('proc-code').fill('COD');
  await page.getByTestId('proc-name').fill('Cash on delivery calls');
  await page.getByTestId('add-proc').click();
  await expect(page.getByTestId('remove-proc-COD')).toBeVisible();
  await page.getByTestId('remove-proc-COD').click();
  await expect(page.getByTestId('remove-proc-COD')).toHaveCount(0);
  // regenerate with the new brand, then remove rule and brand
  await go(page, 'roster');
  await page.getByTestId('generate').click();
  await page.getByTestId('view-brand').click();
  await page.getByTestId('brand-select').selectOption({ label: 'Orbit Tea Co' });
  await expect(page.getByTestId('cov-b-lumen|CS-2026-12-06')).toHaveCount(0);
  await go(page, 'brands');
  await page.getByTestId('remove-rule-CS').click();
  await expect(page.getByTestId('rule-CS')).toHaveCount(0);
  await page.getByTestId('remove-brand').click();
  await expect(page.locator('.brand-list')).not.toContainText('Orbit Tea');
  await go(page, 'roster');
  await page.getByTestId('view-brand').click();
  await expect(page.getByTestId('brand-select').locator('option')).toHaveCount(24);
});

test('leave, comp-off and holiday forms validate and apply', async ({ app: page }) => {
  await go(page, 'leave');
  await page.getByTestId('lv-emp').selectOption({ label: 'Riya Shah' });
  await page.getByTestId('add-leave').click();
  await expect(page.locator('.form-msg.err', { hasText: /both dates/ })).toBeVisible();
  await page.getByTestId('lv-start').fill('2026-12-10');
  await page.getByTestId('lv-end').fill('2026-12-08');
  await page.getByTestId('add-leave').click();
  await expect(page.locator('.form-msg.err', { hasText: /before start/ })).toBeVisible();
  await page.getByTestId('lv-start').fill('2026-12-13');
  await page.getByTestId('lv-end').fill('2026-12-14');
  await page.getByTestId('add-leave').click();
  await expect(page.locator('.form-msg.err', { hasText: 'Overlaps' })).toBeVisible();
  await page.getByTestId('lv-start').fill('2026-12-08');
  await page.getByTestId('lv-end').fill('2026-12-09');
  await page.getByTestId('add-leave').click();
  await expect(page.locator('.form-msg.ok')).toBeVisible();
  await page.getByTestId('co-emp').selectOption({ label: 'Kavya Reddy' });
  await page.getByTestId('co-date').fill('2026-12-07');
  await page.getByTestId('add-co').click();
  await expect(page.locator('.form-msg.err', { hasText: 'already recorded' })).toBeVisible();
  await page.getByTestId('hol-date').fill('2026-12-25');
  await page.getByTestId('hol-name').fill('Dup');
  await page.getByTestId('add-hol').click();
  await expect(page.locator('.form-msg.err', { hasText: 'already a holiday' })).toBeVisible();
  await page.getByTestId('hol-date').fill('2026-12-10');
  await page.getByTestId('hol-name').fill('Company offsite');
  await page.getByTestId('add-hol').click();
  await expect(page.locator('.form-msg.ok').last()).toBeVisible();
  await go(page, 'roster');
  await expect(page.getByTestId('stale')).toBeVisible();
  await page.getByTestId('generate').click();
  await expect(cell(page, 'e-riya', '2026-12-08')).toHaveAttribute('data-status', 'L');
  await expect(cell(page, 'e-riya', '2026-12-09')).toHaveAttribute('data-status', 'L');
  await expect(cell(page, 'e-vikram', '2026-12-10')).toHaveAttribute('data-status', 'PH');
  await expect(page.getByTestId('day-2026-12-10')).toHaveClass(/hol/);
});

test('settings clamp and change the checks; reset restores the sample', async ({ app: page }) => {
  acceptDialogs(page);
  await go(page, 'settings');
  await page.getByTestId('set-maxShiftHours').fill('0');
  await page.getByTestId('set-maxShiftHours').press('Enter');
  await expect(page.getByTestId('set-maxShiftHours')).toHaveValue('1');
  await page.getByTestId('set-maxShiftHours').fill('14');
  await page.getByTestId('set-maxShiftHours').press('Enter');
  await go(page, 'roster');
  await expect(page.getByTestId('errors')).toHaveText('4');
  await go(page, 'settings');
  await page.getByTestId('reset').click();
  await expect(page).toHaveURL(/#\/roster$/);
  await expect(page.getByTestId('errors')).toHaveText('5');
});
