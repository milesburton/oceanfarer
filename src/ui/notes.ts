import type { Note } from '../content/notes.ts';
import { SEA_NOTES } from '../content/notes.ts';
import type { Water } from '../content/waters.ts';
import { escaped } from './html.ts';

/** What is known about something, with where to read more. */
export const noteList = (notes: readonly Note[]): string =>
  notes
    .map(
      ({ text, source, url }) =>
        `<p class="note">${escaped(text)} <a href="${escaped(url)}" target="_blank" rel="noopener">${escaped(source)}</a></p>`,
    )
    .join('');

/** Folded away, so it never gets in the way of sailing. */
export const aboutWaters = (water: Water | undefined): string =>
  water
    ? `<details class="waters"><summary>${SEA_NOTES[water].title}</summary>${noteList(SEA_NOTES[water].notes)}</details>`
    : '';
