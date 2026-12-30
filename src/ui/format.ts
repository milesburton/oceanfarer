import { dateOf } from '../sim/weather.ts';

/** Shillings as pounds and shillings. */
export const money = (shillings: number): string => {
  const [sign, all] = [shillings < 0 ? '-' : '', Math.abs(Math.round(shillings))];
  const [pounds, left] = [Math.floor(all / 20), all % 20];
  if (pounds === 0) return `${sign}${left}s`;
  return `${sign}£${pounds.toLocaleString('en-GB')}${left > 0 ? ` ${left}s` : ''}`;
};

export const date = (day: number): string =>
  dateOf(day).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });

export const days = (count: number): string => `${count} day${count === 1 ? '' : 's'}`;
export const miles = (count: number): string => `${Math.round(count).toLocaleString('en-GB')} miles`;
/** Part-used barrels count as whole ones on the page. */
export const units = (amount: number): string => String(Math.ceil(amount - 1e-6));
