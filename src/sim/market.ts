import { GOOD_IDS, GOODS, type GoodId } from '../content/goods.ts';
import { PORTS, type PortId } from '../content/ports.ts';
import { ROLES, type Role } from '../content/ships.ts';
import { hash } from './random.ts';
import { SALT } from './salts.ts';
import type { Voyage } from './types.ts';

const PORT_IDS = Object.keys(PORTS) as readonly PortId[];
type Market = Pick<Voyage, 'seed' | 'port' | 'sold'>;

/** What everyone knows a good costs in a port. */
const usualPrice = (port: PortId, good: GoodId): number =>
  GOODS[good].price * (PORTS[port].prices[good] ?? 1);

/** Shillings for one unit. The same all voyage, but different from one voyage to the next. */
export const priceOf = (seed: number, port: PortId, good: GoodId): number => {
  const luck = 0.92 + 0.16 * hash(seed, PORT_IDS.indexOf(port), GOOD_IDS.indexOf(good), SALT.price);
  return Math.max(1, Math.round(usualPrice(port, good) * luck));
};

export const isOffered = (port: PortId, good: GoodId): boolean =>
  GOODS[good].kind !== 'cargo' || PORTS[port].offers.includes(good);

/** Merchants pay less than they charge, and much less for part-used stores. */
const share = (good: GoodId): number => (GOODS[good].kind === 'cargo' ? 0.95 : 0.6);
/** The more of a cargo a port has just bought, the less it pays for the next. */
const glut = (port: PortId, good: GoodId, sold: number): number =>
  GOODS[good].kind === 'cargo'
    ? Math.max(0.4, 1 - (0.5 * sold) / (GOODS[good].demand * PORTS[port].size))
    : 1;

/** What the next unit sells for, after `more` others. */
export const sellPrice = ({ seed, port, sold }: Market, good: GoodId, more = 0): number =>
  Math.floor(priceOf(seed, port, good) * share(good) * glut(port, good, (sold[good] ?? 0) + more));

export const saleValue = (market: Market, good: GoodId, amount: number): number =>
  Array.from({ length: Math.floor(amount) }, (_, i) => sellPrice(market, good, i)).reduce((a, b) => a + b, 0);

/** What a unit should sell for in a port not yet seen. This is hearsay: the real price will differ. */
export const usualSale = (port: PortId, good: GoodId, sold = 0): number =>
  Math.floor(usualPrice(port, good) * share(good) * glut(port, good, sold));

/** Whether anyone in this trade is looking for a ship. Portsmouth has everyone; elsewhere it varies. */
export const isForHire = (seed: number, port: PortId, role: Role): boolean =>
  port === 'portsmouth' ||
  role === 'sailor' ||
  hash(seed, PORT_IDS.indexOf(port), Object.keys(ROLES).indexOf(role), SALT.hiring) < 0.6;
