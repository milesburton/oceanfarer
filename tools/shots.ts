/** Takes pictures of the running game for a person to look at. Usage: node tools/shots.ts <url> <folder> */
import { chromium } from '@playwright/test';

const [url = 'http://localhost:4630', folder = 'test-results'] = process.argv.slice(2);
const SHOTS = [
  { name: 'fair', weather: 15, cargo: 60, sail: 100, seconds: 9, size: [1280, 800] },
  { name: 'storm', weather: 100, cargo: 60, sail: 35, seconds: 5, size: [1280, 800] },
  { name: 'laden', weather: 30, cargo: 150, sail: 100, seconds: 4, size: [1280, 800] },
  { name: 'phone', weather: 15, cargo: 60, sail: 100, seconds: 3, size: [390, 844] },
] as const;

const browser = await chromium.launch({
  args: ['--use-gl=angle', '--use-angle=gl-egl', '--ignore-gpu-blocklist'],
});
for (const shot of SHOTS) {
  const [width, height] = shot.size;
  const page = await browser.newPage({ viewport: { width, height } });
  page.on('console', (m) => m.type() === 'error' && console.error(shot.name, m.text()));
  page.on('pageerror', (e) => console.error(shot.name, e.message));
  await page.goto(url);
  await page.waitForSelector('body[data-ready]');
  for (const id of ['weather', 'cargo', 'sail'] as const) await page.locator(`#${id}`).fill(String(shot[id]));
  await page.waitForTimeout(shot.seconds * 1000);
  await page.screenshot({ path: `${folder}/${shot.name}.png` });
  const frames = await page.evaluate(
    () =>
      new Promise<number>((done) => {
        let count = 0;
        const start = performance.now();
        const tick = () => {
          count += 1;
          if (performance.now() - start < 1000) requestAnimationFrame(tick);
          else done(count);
        };
        tick();
      }),
  );
  console.log(shot.name, `${frames} frames a second`);
  await page.close();
}
await browser.close();
