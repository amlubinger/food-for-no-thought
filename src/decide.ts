import type { Entry } from './records';
import type { Spot } from './types';

export type Mode = 'drive' | 'walk';
export type Origin = 'any' | 'here' | 'home' | 'other';

export interface Filters {
  status: 'any' | 'want' | 'been';
  types: string[];
  cuisines: string[];
  meals: string[];
  attire: string[];
  service: string[];
  prices: number[];
  minRating: number;
  origin: Origin;
  other: Spot | null;
  mode: Mode;
  /** Minutes. Either can be used alone. */
  minTime: number | null;
  maxTime: number | null;
}

export const NO_FILTERS: Filters = {
  status: 'any', types: [], cuisines: [], meals: [], attire: [], service: [], prices: [], minRating: 0,
  origin: 'any', other: null, mode: 'drive', minTime: null, maxTime: null,
};

const overlaps = (wanted: string[], has: string[]) => !wanted.length || wanted.some((w) => has.includes(w));

/** Everything except travel time, which needs a lookup. Within a group any match counts; groups combine. */
export function matches(e: Entry, f: Filters): boolean {
  const p = e.place;
  return (
    (f.status === 'any' || (f.status === 'been') === e.been) &&
    overlaps(f.types, [p.type]) && overlaps(f.cuisines, p.cuisines) && overlaps(f.meals, p.meals) &&
    overlaps(f.attire, p.attire) && overlaps(f.service, p.service) &&
    (!f.prices.length || f.prices.includes(p.price)) &&
    // A minimum rating can only judge places that have one.
    (!f.minRating || (e.rating !== null && e.rating >= f.minRating))
  );
}

export interface Trip {
  minutes: number;
  /** True when Apple Maps wasn't available and this is a straight-line guess. */
  approx: boolean;
}

export function withinTime(trip: Trip | null | undefined, f: Filters): boolean {
  if (f.minTime === null && f.maxTime === null) return true;
  if (!trip) return false;
  return (f.minTime === null || trip.minutes >= f.minTime) && (f.maxTime === null || trip.minutes <= f.maxTime);
}

export function kmBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const rad = Math.PI / 180;
  const s =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(s)));
}

/** Rough door-to-door guess: roads are about 1.35x the straight line, and long drives are faster. */
export function guessMinutes(km: number, mode: Mode): number {
  const road = km * 1.35;
  if (mode === 'walk') return (road / 4.8) * 60;
  return 3 + (Math.min(road, 15) / 30) * 60 + (Math.max(0, road - 15) / 80) * 60;
}

/** New places come up most, then ones you rated well. "Wouldn't go back" is rare but possible. */
export function weight(e: Entry): number {
  if (e.reviews.some((r) => r.again === 'no')) return 0.15;
  if (e.rating === null) return e.been ? 2 : 4;
  return Math.max(0.5, e.rating - 1.5);
}

export function pick(list: Entry[], skip: ReadonlySet<string>, random = Math.random): Entry | null {
  const pool = list.filter((e) => !skip.has(e.place.id));
  let roll = random() * pool.reduce((sum, e) => sum + weight(e), 0);
  for (const e of pool) {
    roll -= weight(e);
    if (roll < 0) return e;
  }
  return pool.at(-1) ?? null;
}
