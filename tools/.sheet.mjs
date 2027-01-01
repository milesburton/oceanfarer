import { readFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const [out, cols, w, h, side, ...files] = process.argv.slice(2);
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: cols * w, height: Math.ceil(files.length / cols) * h } });
await p.setContent(
  `<body style="margin:0;display:flex;flex-wrap:wrap">${files.map((f) => `<div style="overflow:hidden;position:relative;width:${w}px;height:${h}px"><img style="position:absolute;${side}:0;height:100%" src="data:image/png;base64,${readFileSync(f).toString('base64')}"></div>`).join('')}</body>`,
);
await p.waitForTimeout(500);
await p.screenshot({ path: out });
await b.close();
