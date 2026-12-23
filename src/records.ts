import type { Place, Rec, Review } from './types';

const str = (v: unknown, max = 4000) => (typeof v === 'string' ? v.slice(0, max) : '');
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const strs = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
const clamp = (v: unknown, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(num(v) ?? lo)));

/** Turns anything from a backup file or the network into a valid record, or null. */
export function normalize(raw: unknown): Rec | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const id = str(r.id, 64);
  const updatedAt = num(r.updatedAt);
  if (!/^[\w-]+$/.test(id) || updatedAt === null) return null;
  const base = { id, updatedAt, createdAt: num(r.createdAt) ?? updatedAt, deleted: r.deleted === true };
  if (r.kind === 'place') {
    const lat = num(r.lat);
    const lng = num(r.lng);
    const located = lat !== null && lng !== null && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
    return {
      ...base, kind: 'place', name: str(r.name, 200) || 'Unnamed place', address: str(r.address, 400),
      lat: located ? lat : null, lng: located ? lng : null,
      phone: str(r.phone, 40), url: safeUrl(r.url), type: str(r.type, 40) || 'Restaurant',
      cuisines: strs(r.cuisines), meals: strs(r.meals), attire: strs(r.attire), service: strs(r.service),
      price: clamp(r.price, 0, 4), been: r.been === true, note: str(r.note),
    };
  }
  if (r.kind === 'review') {
    const date = str(r.date, 10);
    return {
      ...base, kind: 'review', placeId: str(r.placeId, 64), by: str(r.by, 40) || 'Someone',
      date: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : isoDate(new Date(base.createdAt)),
      rating: clamp(r.rating, 1, 5), again: r.again === 'no' || r.again === 'maybe' ? r.again : 'yes', note: str(r.note),
    };
  }
  return null;
}

export function safeUrl(v: unknown): string {
  const s = str(v, 1000);
  return /^https?:\/\//i.test(s) ? s : '';
}

/** Newest edit of each record wins. Returns the same map when nothing changed. */
export function merge(current: Map<string, Rec>, incoming: Rec[]): Map<string, Rec> {
  let next = current;
  for (const r of incoming) {
    const mine = next.get(r.id);
    if (mine && mine.updatedAt >= r.updatedAt) continue;
    if (next === current) next = new Map(current);
    next.set(r.id, r);
  }
  return next;
}

export interface Entry {
  place: Place;
  /** Newest visit first. */
  reviews: Review[];
  been: boolean;
  rating: number | null;
}

export function entries(records: Map<string, Rec>): Entry[] {
  const byPlace = new Map<string, Review[]>();
  for (const r of records.values()) {
    if (r.kind !== 'review' || r.deleted) continue;
    byPlace.set(r.placeId, [...(byPlace.get(r.placeId) ?? []), r]);
  }
  const out: Entry[] = [];
  for (const p of records.values()) {
    if (p.kind !== 'place' || p.deleted) continue;
    const reviews = (byPlace.get(p.id) ?? []).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
    out.push({ place: p, reviews, been: p.been || reviews.length > 0, rating: averageRating(reviews) });
  }
  return out;
}

/** Average of each person's own average, so one of you going more often doesn't outvote the other. */
export function averageRating(reviews: Review[]): number | null {
  const people = new Map<string, number[]>();
  for (const r of reviews) {
    const who = r.by.trim().toLowerCase();
    people.set(who, [...(people.get(who) ?? []), r.rating]);
  }
  if (!people.size) return null;
  const means = [...people.values()].map((v) => v.reduce((a, b) => a + b, 0) / v.length);
  return means.reduce((a, b) => a + b, 0) / means.length;
}

export function isoDate(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function newId(): string {
  return randomCode(16);
}

/** No i, l, o, 0 or 1, which are easy to misread. */
const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789_';
export function randomCode(length: number, alphabet = ALPHABET): string {
  const out: string[] = [];
  while (out.length < length) {
    for (const b of crypto.getRandomValues(new Uint8Array(length))) {
      // Reject the uneven tail so every symbol is equally likely.
      if (b < 256 - (256 % alphabet.length) && out.length < length) out.push(alphabet[b % alphabet.length]);
    }
  }
  return out.join('');
}

/** The sharing code is the key to the shared list: 24 symbols, about 118 bits. */
export const newShareCode = () => randomCode(24, 'abcdefghjkmnpqrstuvwxyz23456789');
export const cleanCode = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
export const validCode = (s: string) => /^[a-hj-km-np-z2-9]{24}$/.test(s);
export const prettyCode = (s: string) => s.replace(/(.{4})(?=.)/g, '$1-');
