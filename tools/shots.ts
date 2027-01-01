/** Takes pictures of the running game for a person to look at. Usage: node tools/shots.ts <url> <folder> [name] */
import { chromium, type Page } from '@playwright/test';

const [url = 'http://localhost:4630', folder = 'test-results', only] = process.argv.slice(2);
const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();
const watch = async (page: Page, untilDay: number) => {
  await press(page, 'Watch an automatic captain');
  await page.waitForFunction((day) => Number(document.body.dataset.day) >= day, untilDay, {
    timeout: 60_000,
  });
  await press(page, 'Pause');
};
const steered = async (page: Page, wait: number) => {
  await press(page, 'Leave it to the mate');
  await page.waitForTimeout(wait);
};
const toSingapore = async (page: Page) => {
  await press(page, 'Watch an automatic captain');
  await page.waitForSelector('body[data-ended="arrived"]', { timeout: 150_000 });
};
type Shot = readonly [string, number, number, string, (page: Page) => Promise<void>];
const SHOTS: readonly Shot[] = [
  ['start', 1280, 800, '?seed=7', async () => {}],
  ['ship-tab', 1280, 800, '?seed=7', (page) => press(page, 'I will be captain')],
  [
    'stores',
    1280,
    800,
    '?seed=7',
    async (page) => {
      await press(page, 'I will be captain');
      await press(page, 'Crew');
      for (let i = 0; i < 16; i++) await press(page, 'Hire a sailor');
      await press(page, 'Stores');
      await press(page, 'Buy what the mate advises');
    },
  ],
  ['chart', 1280, 800, '?seed=7&pace=40', (page) => watch(page, 60)],
  [
    'closer',
    1280,
    800,
    '?seed=7&pace=40',
    async (page) => {
      await watch(page, 130);
      await press(page, 'Closer');
    },
  ],
  [
    'quay',
    1280,
    800,
    '?seed=7',
    async (page) => {
      await press(page, 'I will be captain');
      await press(page, 'See the ship');
    },
  ],
  [
    'at-sea',
    1280,
    800,
    '?seed=7&pace=40',
    async (page) => {
      await watch(page, 50);
      await press(page, 'See the ship');
    },
  ],
  ['end', 1280, 800, '?seed=3&pace=90', toSingapore],
  ['phone-end', 390, 844, '?seed=3&pace=90', toSingapore],
  [
    'books',
    1280,
    800,
    '?seed=3&pace=90',
    async (page) => {
      await toSingapore(page);
      await page.getByText('Where the money went').click();
    },
  ],
  [
    'note',
    1280,
    800,
    '?seed=7&pace=40',
    async (page) => {
      await watch(page, 45);
      await page.locator('.waters summary').click();
    },
  ],
  ...(['storm', 'rocks', 'pirates'] as const).flatMap((kind): readonly Shot[] => [
    [`${kind}-brief`, 1280, 800, `?seed=7&try=${kind}`, async () => {}],
    [kind, 1280, 800, `?seed=7&try=${kind}`, (page) => steered(page, 12_000)],
    [`phone-${kind}`, 390, 844, `?seed=7&try=${kind}`, (page) => steered(page, 7_500)],
  ]),
  ['broadside', 1280, 800, '?seed=7&try=pirates', (page) => steered(page, 26_000)],
  ['phone-port', 390, 844, '?seed=7', (page) => press(page, 'I will be captain')],
  ['phone-sea', 390, 844, '?seed=7&pace=40', (page) => watch(page, 60)],
];

const browser = await chromium.launch({
  args: ['--use-gl=angle', '--use-angle=gl-egl', '--ignore-gpu-blocklist'],
});
for (const [name, width, height, query, act] of SHOTS) {
  if (only && only !== name) continue;
  const page = await browser.newPage({ viewport: { width, height } });
  page.on('console', (m) => m.type() === 'error' && console.error(name, m.text()));
  page.on('pageerror', (e) => console.error(name, e.message));
  try {
    await page.goto(url + query);
    await page.waitForSelector('body[data-ready]');
    await act(page);
    await page.waitForTimeout(1500);
  } catch (error) {
    console.error(name, String(error).split('\n').slice(0, 4).join(' '));
  }
  await page.screenshot({ path: `${folder}/${name}.png` });
  console.log(name);
  await page.close();
}
await browser.close();
