import { GOOD_IDS, GOODS, type GoodId } from '../content/goods.ts';
import { PORTS, type PortId } from '../content/ports.ts';
import { hash } from './random.ts';
import { SALT } from './salts.ts';

/** Shillings for one unit. The same all voyage, but different from one voyage to the next. */
export const priceOf = (seed: number, port: PortId, good: GoodId): number => {
  const ports = Object.keys(PORTS);
  const luck = 0.92 + 0.16 * hash(seed, ports.indexOf(port), GOOD_IDS.indexOf(good), SALT.price);
  return Math.max(1, Math.round(GOODS[good].price * (PORTS[port].prices[good] ?? 1) * luck));
};

/** Merchants pay less than they charge, and much less for part-used stores. */
export const sellPrice = (seed: number, port: PortId, good: GoodId): number =>
  Math.floor(priceOf(seed, port, good) * (GOODS[good].kind === 'cargo' ? 0.95 : 0.6));
