// @ts-check
import starlight from '@astrojs/starlight';
import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://milesburton.com',
  base: '/oceanfarer/docs',
  integrations: [
    starlight({
      title: 'Oceanfarer docs',
      description: 'How the voyage works, and how to change it.',
      social: [{ icon: 'github', label: 'GitHub', href: 'https://github.com/milesburton/oceanfarer' }],
      locales: { root: { label: 'English', lang: 'en-GB' } },
      sidebar: [
        { label: 'Overview', slug: 'index' },
        { label: 'Guides', items: [{ label: 'Playing', slug: 'guides/playing' }, { label: 'Developing', slug: 'guides/developing' }] },
        {
          label: 'Reference',
          items: [
            { label: 'Rules of the voyage', slug: 'reference/voyage' },
            { label: 'Ports and trade', slug: 'reference/trade' },
            { label: 'Storms, rocks and pirates', slug: 'reference/hazards' },
            { label: 'The harbours', slug: 'reference/harbours' },
            { label: 'The history behind it', slug: 'reference/history' },
            { label: 'The account at the end', slug: 'reference/account' },
            { label: 'The automatic captain', slug: 'reference/captain' },
            { label: 'Balance', slug: 'reference/balance' },
            { label: 'Sailing the ship', slug: 'reference/sailing' },
            { label: 'Credits and licences', slug: 'reference/credits' },
            { label: 'Roadmap', slug: 'reference/roadmap' },
          ],
        },
        {
          label: 'Decisions',
          items: [
            { label: '1825, round the Cape', slug: 'decisions/setting' },
            { label: '3D drawn as pixel art', slug: 'decisions/pixel-art' },
            { label: 'A real chart', slug: 'decisions/chart' },
            { label: 'Hazards inside the simulation', slug: 'decisions/hazards' },
            { label: 'The slave trade', slug: 'decisions/slave-trade' },
          ],
        },
      ],
    }),
  ],
});
