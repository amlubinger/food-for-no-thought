import { describe, expect, it } from 'vitest';
import { guessMinutes, matches, NO_FILTERS, pick, withinTime } from '../src/decide';
import { averageRating, cleanCode, entries, merge, newShareCode, normalize, prettyCode, validCode } from '../src/records';
import type { Place, Rec, Review } from '../src/types';

const place = (id: string, more: Partial<Place> = {}): Place => ({
  id, kind: 'place', createdAt: 1, updatedAt: 1, deleted: false, name: id, address: '', lat: 1, lng: 1, phone: '', url: '',
  type: 'Restaurant', cuisines: ['Thai'], meals: ['Dinner'], attire: ['Casual'], service: ['Eat there'], price: 2, been: false, note: '', ...more,
});
const review = (id: string, placeId: string, by: string, rating: number, more: Partial<Review> = {}): Review => ({
  id, kind: 'review', createdAt: 1, updatedAt: 1, deleted: false, placeId, by, rating, date: '2026-01-01', again: 'yes', note: '', ...more,
});
const map = (...r: Rec[]) => new Map(r.map((x) => [x.id, x]));
const one = (...r: Rec[]) => entries(map(...r))[0];

describe('merge', () => {
  it('keeps the newest edit whichever way round it arrives', () => {
    const a = place('a', { note: 'old', updatedAt: 1 });
    const b = place('a', { note: 'new', updatedAt: 2 });
    expect(merge(map(a), [b]).get('a')).toBe(b);
    expect(merge(map(b), [a]).get('a')).toBe(b);
  });
  it('does not bring back a deleted place', () => {
    const merged = merge(map(place('a', { deleted: true, updatedAt: 5 })), [place('a', { updatedAt: 4 })]);
    expect(entries(merged)).toEqual([]);
  });
});

describe('entries', () => {
  it('counts a reviewed place as been, until the review is deleted', () => {
    expect(one(place('a'), review('r', 'a', 'Sam', 4)).been).toBe(true);
    expect(one(place('a'), review('r', 'a', 'Sam', 4, { deleted: true })).been).toBe(false);
  });
  it('weighs each person equally', () => {
    expect(averageRating([review('1', 'a', 'Sam', 5), review('2', 'a', 'sam ', 5), review('3', 'a', 'Alex', 3)])).toBe(4);
  });
});

describe('filters', () => {
  const e = one(place('a', { meals: ['Lunch', 'Dinner'] }));
  it('matches any choice in a group, and needs every group', () => {
    expect(matches(e, NO_FILTERS)).toBe(true);
    expect(matches(e, { ...NO_FILTERS, meals: ['Breakfast', 'Lunch'] })).toBe(true);
    expect(matches(e, { ...NO_FILTERS, meals: ['Lunch'], cuisines: ['Pizza'] })).toBe(false);
    expect(matches(e, { ...NO_FILTERS, attire: ['Dressy'] })).toBe(false);
    expect(matches(e, { ...NO_FILTERS, service: ['Takeout'] })).toBe(false);
    expect(matches(e, { ...NO_FILTERS, status: 'been' })).toBe(false);
    expect(matches(e, { ...NO_FILTERS, minRating: 3 })).toBe(false);
  });
  it('applies minimum and maximum time separately or together', () => {
    const t = (minutes: number) => ({ minutes, approx: false });
    const ok = (m: number, minTime: number | null, maxTime: number | null) => withinTime(t(m), { ...NO_FILTERS, minTime, maxTime });
    expect([ok(10, null, 10), ok(11, null, 10)]).toEqual([true, false]);
    expect([ok(20, 20, null), ok(19, 20, null)]).toEqual([true, false]);
    expect([ok(9, 10, 20), ok(15, 10, 20), ok(21, 10, 20)]).toEqual([false, true, false]);
    expect(withinTime(null, NO_FILTERS)).toBe(true);
    expect(withinTime(null, { ...NO_FILTERS, maxTime: 60 })).toBe(false);
  });
  it('guesses sensible travel times', () => {
    expect(guessMinutes(1, 'walk')).toBeCloseTo(16.9, 0);
    expect(guessMinutes(5, 'drive')).toBeGreaterThan(10);
    expect(guessMinutes(5, 'drive')).toBeLessThan(25);
  });
});

describe('pick', () => {
  const list = entries(map(place('a'), place('b'), review('r', 'b', 'Sam', 1, { again: 'no' })));
  it('never picks something passed on, and runs out cleanly', () => {
    for (let i = 0; i < 50; i++) expect(pick(list, new Set(['a']))?.place.id).toBe('b');
    expect(pick(list, new Set(['a', 'b']))).toBeNull();
  });
  it('rarely suggests somewhere you would not go back to', () => {
    const rolls = Array.from({ length: 100 }, (_, i) => pick(list, new Set(), () => i / 100)?.place.id);
    expect(rolls.filter((id) => id === 'b').length).toBeLessThan(6);
  });
});

describe('outside data', () => {
  it('drops junk and unsafe links', () => {
    expect(normalize(null)).toBeNull();
    expect(normalize({ kind: 'place', id: '../x', updatedAt: 1 })).toBeNull();
    const p = normalize({ kind: 'place', id: 'a', updatedAt: 1, url: 'javascript:alert(1)', lat: 999, lng: 0, meals: 'x' }) as Place;
    expect([p.url, p.lat, p.meals]).toEqual(['', null, []]);
  });
  it('makes sharing codes that survive being typed back in', () => {
    const code = newShareCode();
    expect(validCode(code)).toBe(true);
    expect(cleanCode(prettyCode(code).toUpperCase())).toBe(code);
  });
});
