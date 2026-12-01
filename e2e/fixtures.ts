import { test as base, expect } from '@playwright/test';
import type { Page } from '@playwright/test';

/** Every test fails if the page logs a console error or throws. */
export const test = base.extend<{ app: Page }>({
  app: async ({ page }, use) => {
    const errors: string[] = [];
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto('/');
    await page.evaluate(() => localStorage.clear());
    await page.goto('/#/roster');
    await expect(page.getByTestId('month-name')).toContainText('December');
    await use(page);
    expect(errors, 'console errors').toEqual([]);
  },
});
export { expect };

export const go = async (page: Page, id: string) => {
  await page.getByTestId(`nav-${id}`).click();
  await expect(page).toHaveURL(new RegExp(`#/${id}$`));
};
export const errorsCount = async (page: Page) => Number(await page.getByTestId('errors').innerText());
export const cell = (page: Page, emp: string, date: string) => page.getByTestId(`cell-${emp}-${date}`);
export const acceptDialogs = (page: Page) => page.on('dialog', (d) => d.accept());
