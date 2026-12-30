import { expect, test } from '@playwright/test';

test('the sea is drawn, the ship steers, and nothing goes wrong', async ({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
  await page.goto('/');
  await page.waitForSelector('body[data-ready]');
  const canvas = page.locator('#sea');
  const before = await canvas.screenshot();
  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(1500);
  await page.keyboard.up('ArrowRight');
  expect((await canvas.screenshot()).equals(before)).toBe(false);
  expect(problems).toEqual([]);
});
