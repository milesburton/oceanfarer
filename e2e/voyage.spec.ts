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
  const problems = await open(page, '?seed=11&pace=40');
  await fitOut(page);
  await press(page, 'Cargo');
  await press(page, 'Buy 10 cloth');
  await press(page, 'Buy 10 cloth');
  await press(page, 'Sail');
  await expect(page.getByText('The mate says she is ready.')).toBeVisible();
  await press(page, 'Mate steers');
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
  // On this seed the mate brings a well-kept ship through every hazard.
  await expect(page.getByRole('heading', { name: 'Singapore!' })).toBeVisible({ timeout: 90_000 });
  expect(problems).toEqual([]);
});

test('the captain can take over at sea, hand back, and reach Singapore alone', async ({ page }) => {
  const problems = await open(page, '?seed=7&pace=10');
  await fitOut(page);
  await press(page, 'Sail');
  await press(page, 'Mate steers');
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

for (const [way, viewport] of Object.entries({
  upright: { width: 360, height: 640 },
  'on its side': { width: 740, height: 360 },
}))
  test.describe(`a phone held ${way}`, () => {
    test.use({ viewport, hasTouch: true, isMobile: true });

    test('fits every screen, with buttons big enough for a finger', async ({ page }) => {
      await open(page, '?seed=7');
      await page.getByRole('button', { name: 'I will be captain' }).tap();
      for (const tab of ['Ashore', 'Ship', 'Crew', 'Stores', 'Cargo', 'Sail']) {
        await page.getByRole('button', { name: tab, exact: true }).tap();
        const { wide, small } = await page.evaluate(() => ({
          wide: [document.documentElement, ...document.querySelectorAll('#bar, #panel')].some(
            (e) => e.scrollWidth > e.clientWidth,
          ),
          small: [...document.querySelectorAll('button')]
            .filter((b) => b.getBoundingClientRect().height < 44)
            .map((b) => b.textContent),
        }));
        expect(wide, tab).toBe(false);
        expect(small, tab).toEqual([]);
      }
    });

    test('can steer with one finger and fire with another', async ({ page }) => {
      await open(page, '?seed=7&try=pirates');
      await page.getByRole('button', { name: 'Take the helm', exact: true }).tap();
      const wheel = page.locator('[data-hold="port"]');
      const middle = async (name: string) => {
        const box = await page.getByRole('button', { name }).boundingBox();
        if (!box) throw new Error(`${name} is not on the screen`);
        return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
      };
      const first = { ...(await middle('◀ Left')), id: 1 };
      const second = { ...(await middle('Fire right guns')), id: 2 };
      const touch = await page.context().newCDPSession(page);
      const send = (type: 'touchStart' | 'touchEnd', touchPoints: readonly (typeof first)[]) =>
        touch.send('Input.dispatchTouchEvent', { type, touchPoints: [...touchPoints] });
      await send('touchStart', [first]);
      await expect(wheel).toHaveAttribute('aria-pressed', 'true', { timeout: 30_000 });
      // The guns are soon loaded again, so start watching first.
      const fired = page.getByRole('button', { name: /^Loading/ }).waitFor({ timeout: 60_000 });
      await send('touchStart', [first, second]);
      await fired;
      // Names the finger that lifts. The wheel must still be held a moment later.
      await send('touchEnd', [second]);
      await page.waitForTimeout(500);
      await expect(wheel).toHaveAttribute('aria-pressed', 'true');
      await send('touchEnd', [first]);
      await expect(wheel).toHaveAttribute('aria-pressed', 'false', { timeout: 30_000 });
    });
  });

test('each port has its own scene, and the chart helps with where to go next', async ({ page }) => {
  const problems = await open(page, '?seed=7&port=cape-town');
  const body = page.locator('body');
  await expect(body).toHaveAttribute('data-scene', 'ship');
  await press(page, 'Sail');
  await expect(body).toHaveAttribute('data-scene', 'chart');
  await press(page, 'Crew');
  await expect(body).toHaveAttribute('data-scene', 'ship');
  await press(page, 'See the chart');
  await expect(body).toHaveAttribute('data-scene', 'chart');
  expect(problems).toEqual([]);
});

test('steering through a storm by hand', async ({ page }) => {
  const problems = await open(page, '?seed=7&try=storm');
  await press(page, 'Take the helm');
  const right = page.locator('[data-hold="starboard"]');
  await page.keyboard.down('ArrowRight');
  await expect(right).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.up('ArrowRight');
  await expect(right).toHaveAttribute('aria-pressed', 'false');
  // Held under a finger or mouse, then let go somewhere else.
  await right.hover();
  await page.mouse.down();
  await expect(right).toHaveAttribute('aria-pressed', 'true');
  await page.mouse.move(900, 300);
  await page.mouse.up();
  await expect(right).toHaveAttribute('aria-pressed', 'false');
  await page.keyboard.press('ArrowUp');
  await expect(page.locator('.trim output')).toHaveText('50%');
  expect(problems).toEqual([]);
});

test('a hazard ends with its cost, and the voyage goes on', async ({ page }) => {
  const problems = await open(page, '?seed=7&try=storm&pace=20');
  await press(page, 'Leave it to the mate');
  await expect(page.getByRole('heading', { name: 'The danger is past' })).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('#card')).toContainText('Came through a great storm');
  const before = await day(page);
  await press(page, 'Sail on');
  await expect.poll(() => day(page)).toBeGreaterThan(before);
  expect(problems).toEqual([]);
});

test('pirates can be fired on, on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, '?seed=7&try=pirates');
  await press(page, 'Take the helm');
  await press(page, 'Fire left guns');
  await expect(page.getByRole('button', { name: /^Loading/ })).toBeDisabled();
  await expect(page.getByText('The shots fell wide')).toBeVisible();
  const wide = await page.locator('#panel').evaluate((e) => e.scrollWidth > e.clientWidth);
  expect(wide).toBe(false);
});
