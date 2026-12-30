import { expect, type Page, test } from '@playwright/test';

const press = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: typeof name === 'string' }).click();
const day = async (page: Page) => Number(await page.locator('body').getAttribute('data-day'));
const open = async (page: Page, query: string): Promise<readonly string[]> => {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
  await page.goto(`/${query}`);
  await page.waitForSelector('body[data-ready]');
  return problems;
};
const fitOut = async (page: Page) => {
  await press(page, 'I will be captain');
  await press(page, 'Crew');
  for (const role of ['mate', 'carpenter', 'sailmaker', 'surgeon', 'cook'])
    await press(page, `Hire a ${role}`);
  for (let i = 0; i < 14; i++) await press(page, 'Hire a sailor');
  await press(page, 'Sail');
  await press(page, 'Praia, Cape Verde');
  await press(page, 'Stores');
  await press(page, 'Buy what the mate advises');
};

test('a whole voyage by hand', async ({ page }) => {
  const problems = await open(page, '?seed=7&pace=40');
  await fitOut(page);
  await press(page, 'Cargo');
  await press(page, 'Buy 10 cloth');
  await press(page, 'Buy 10 cloth');
  await press(page, 'Sail');
  await expect(page.getByText('The mate says she is ready.')).toBeVisible();
  await press(page, /^Set sail for Praia/);
  await press(page, '×3');
  for (const next of ['Cape Town', 'Singapore']) {
    await expect(page.locator('#log li').first()).toContainText('Reached', { timeout: 60_000 });
    await expect(page.getByRole('heading', { name: 'About this place' })).toBeVisible();
    await press(page, 'Cargo');
    const sell = page.getByRole('button', { name: 'Sell 1 cloth', exact: true });
    await sell.click();
    await expect(page.locator('#log li').first()).toContainText('Sold cloth: 1 bale');
    await press(page, 'Crew');
    const pay = page.getByRole('button', { name: /^Pay the crew/ });
    if ((await pay.count()) > 0) await pay.click();
    await press(page, 'Sail');
    await press(page, next);
    await press(page, 'Stores');
    await press(page, 'Buy what the mate advises');
    await press(page, 'Ship');
    await expect(page.getByRole('heading', { name: 'Merchant ship' })).toBeVisible();
    // Stops when both are good as new and the buttons switch off.
    const refit = page.locator('button:enabled', { hasText: /^Refit/ }).first();
    while ((await refit.count()) > 0) {
      await refit.click({ timeout: 1000 }).catch(() => undefined);
      await page.waitForTimeout(50);
    }
    await press(page, 'Sail');
    await press(page, new RegExp(`^Set sail for ${next}`));
  }
  // A well-kept ship should always make it on this seed.
  await expect(page.getByRole('heading', { name: 'Singapore!' })).toBeVisible({ timeout: 90_000 });
  expect(problems).toEqual([]);
});

test('the captain can take over at sea, hand back, and reach Singapore alone', async ({ page }) => {
  const problems = await open(page, '?seed=7&pace=10');
  await fitOut(page);
  await press(page, 'Sail');
  await press(page, /^Set sail for Praia/);
  await expect.poll(() => day(page)).toBeGreaterThan(2);
  await press(page, 'Automatic');
  await expect(page.getByText('The captain is in charge')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Press', exact: true })).toBeDisabled();
  await press(page, 'Automatic');
  await press(page, 'Press');
  await expect(page.getByRole('button', { name: 'Press', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await press(page, 'See the ship');
  await expect(page.locator('#sea')).toBeVisible();
  await press(page, 'Automatic');
  await press(page, '×10');
  await page.waitForSelector('body[data-ended="arrived"]', { timeout: 120_000 });
  expect(problems).toEqual([]);
});

test('a voyage is still there after reloading', async ({ page }) => {
  await open(page, '');
  await fitOut(page);
  await press(page, 'Sail');
  await press(page, /^Set sail for Praia/);
  await press(page, 'Pause');
  const heading = page.getByRole('heading', { name: 'Portsmouth to Praia, Cape Verde' });
  await expect(heading).toBeVisible();
  await page.reload();
  await expect(heading).toBeVisible();
  await expect(page.locator('#card')).toBeHidden();
});

test('the screens fit a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, '?seed=7');
  await press(page, 'I will be captain');
  for (const tab of ['Ashore', 'Ship', 'Crew', 'Stores', 'Cargo', 'Sail']) {
    await press(page, tab);
    const wide = await page.locator('#panel').evaluate((e) => e.scrollWidth > e.clientWidth);
    expect(wide, tab).toBe(false);
  }
});
