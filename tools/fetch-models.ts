/** Downloads the art pack, checks it is the expected file, and copies the chosen models. Needs `unzip`. */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const ARCHIVE = 'https://opengameart.org/sites/default/files/kenney_pirate-kit_2.1.zip';
const SHA256 = '667ed2caf92954ddb98f7b7cede831fe99ab75063c26b25e23d32715bee9c943';
const MODELS = [
  'ship-small',
  'ship-medium',
  'ship-large',
  'ship-pirate-medium',
  'rocks-a',
  'rocks-b',
  'rocks-c',
  'patch-sand-foliage',
  'palm-detailed-bend',
  'palm-detailed-straight',
  'tower-complete-small',
  'structure-platform-dock',
  'structure-platform-dock-small',
  'structure',
  'castle-wall',
  'castle-gate',
  'tower-complete-large',
  'patch-grass-foliage',
  'patch-sand',
  'boat-row-small',
  'barrel',
  'crate',
];

const bytes = new Uint8Array(await (await fetch(ARCHIVE)).arrayBuffer());
const found = createHash('sha256').update(bytes).digest('hex');
if (found !== SHA256) throw new Error(`The art pack has changed: expected ${SHA256}, got ${found}`);

const work = mkdtempSync(join(tmpdir(), 'spithead-art-'));
try {
  const archive = join(work, 'pack.zip');
  writeFileSync(archive, bytes);
  execFileSync('unzip', ['-qo', archive, '-d', join(work, 'pack')]);
  const from = join(work, 'pack/Models/GLB format');
  const to = resolve('public/models');
  mkdirSync(join(to, 'Textures'), { recursive: true });
  for (const model of MODELS) copyFileSync(join(from, `${model}.glb`), join(to, `${model}.glb`));
  copyFileSync(join(from, 'Textures/colormap.png'), join(to, 'Textures/colormap.png'));
  console.log(`${MODELS.length} models copied`);
} finally {
  rmSync(work, { recursive: true, force: true });
}
