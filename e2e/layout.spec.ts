import { test, expect, go } from './fixtures';

test('no page scrolls sideways (the roster grid scrolls inside its own frame)', async ({ app: page }) => {
  for (const id of ['roster', 'issues', 'change', 'team', 'brands', 'leave', 'settings']) {
    await go(page, id);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(over, `${id} overflows by ${over}px`).toBeLessThanOrEqual(0);
  }
  await go(page, 'roster');
  for (const v of ['pod', 'brand', 'process', 'employee']) {
    await page.getByTestId(`view-${v}`).click();
    const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(over, `${v} view overflows by ${over}px`).toBeLessThanOrEqual(0);
  }
});
