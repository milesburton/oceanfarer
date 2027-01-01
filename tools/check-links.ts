/** Checks that every link between the built game and docs pages leads somewhere, anchors included. */
import { globSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = resolve('dist');
const BASE = 'https://milesburton.com/oceanfarer/';

const fileFor = (url: URL): string | undefined => {
  const path = join(ROOT, decodeURIComponent(url.pathname.slice(new URL(BASE).pathname.length)));
  return [path, join(path, 'index.html')].find((file) => statSync(file, { throwIfNoEntry: false })?.isFile());
};

const pages = globSync('**/*.html', { cwd: ROOT }).filter((page) => !page.endsWith('404.html'));
const problems = pages.flatMap((page) => {
  const here = new URL(page.replace(/index\.html$/, ''), BASE);
  const html = readFileSync(join(ROOT, page), 'utf8');
  const links = [...html.matchAll(/\s(?:href|src)="([^"]+)"/g)].map((match) => match[1] as string);
  return [...new Set(links)].flatMap((link) => {
    if (/^(data|mailto):/.test(link)) return [];
    const url = new URL(link.replaceAll('&amp;', '&'), here);
    if (url.origin !== here.origin) return [];
    if (!url.href.startsWith(BASE)) return [`${page}: ${link} leaves the site`];
    const file = fileFor(url);
    if (!file) return [`${page}: ${link} is missing`];
    const anchor = decodeURIComponent(url.hash.slice(1));
    return anchor && file.endsWith('.html') && !readFileSync(file, 'utf8').includes(`id="${anchor}"`)
      ? [`${page}: ${link} has no such heading`]
      : [];
  });
});

if (problems.length > 0) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log(`${pages.length} pages, every internal link works`);
