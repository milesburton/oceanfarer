import { deserialise, serialise } from './sim/save.ts';
import type { Voyage } from './sim/types.ts';

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
const KEY = 'oceanfarer-voyage';
/** From when the game was called Spithead. Read, never written, so old voyages still load. */
const OLD_KEY = 'spithead-voyage';

/** Keeps the voyage in the browser. Storage can be full or blocked, so nothing here throws. */
export const createSaves = (store: () => Store) => ({
  load: (): Voyage | undefined => {
    try {
      return deserialise(store().getItem(KEY) ?? store().getItem(OLD_KEY) ?? '');
    } catch {
      return undefined;
    }
  },
  save: (voyage: Voyage): boolean => {
    try {
      store().setItem(KEY, serialise(voyage));
      return true;
    } catch {
      return false;
    }
  },
});
