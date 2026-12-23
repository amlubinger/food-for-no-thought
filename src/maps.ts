import { useEffect, useState } from 'react';
import { MAPKIT_TOKEN } from './config';
import { demoMaps } from './demo';
import { guessMinutes, kmBetween, type Mode, type Trip } from './decide';
import { safeUrl } from './records';
import { DEMO, getState } from './store';
import type { Spot } from './types';

export interface Suggestion {
  title: string;
  subtitle: string;
  ref: unknown;
}
export interface Found extends Spot {
  phone: string;
  url: string;
  /** One of our place types, guessed from Apple's category. */
  type: string | null;
}
export interface MapsProvider {
  suggest(query: string, near: Point | null, addresses: boolean): Promise<Suggestion[]>;
  resolve(s: Suggestion): Promise<Found>;
  /** At most 10 destinations. Null where there is no route. */
  minutes(from: Point, to: Point[], mode: Mode): Promise<(number | null)[]>;
}
export interface Point {
  lat: number;
  lng: number;
}

export const MAPS_READY = DEMO || Boolean(MAPKIT_TOKEN);
export const HAS_APPLE_MAP = !DEMO && Boolean(MAPKIT_TOKEN);

const TIMEOUT = 12000;
function timed<T>(start: (done: (e: Error | null, v: T) => void) => void): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('Apple Maps took too long to answer.')), TIMEOUT);
    start((e, v) => {
      clearTimeout(t);
      if (e) reject(e);
      else resolve(v);
    });
  });
}

let loading: Promise<void> | null = null;
export function loadMapKit(): Promise<void> {
  loading ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://cdn.apple-mapkit.com/mk/5.x.x/mapkit.js';
    s.crossOrigin = 'anonymous';
    s.onload = () => {
      mapkit.addEventListener('error', (e: any) => console.error('MapKit:', e.status));
      mapkit.init({ authorizationCallback: (done) => done(MAPKIT_TOKEN) });
      resolve();
    };
    s.onerror = () => {
      loading = null;
      s.remove();
      reject(new Error("Couldn't reach Apple Maps."));
    };
    document.head.append(s);
  });
  return loading;
}

const CATEGORY: Record<string, string> = {
  Restaurant: 'Restaurant', Cafe: 'Cafe', Bakery: 'Bakery', Brewery: 'Bar', Winery: 'Bar', Nightlife: 'Bar', FoodMarket: 'Market',
};

const appleMaps: MapsProvider = {
  async suggest(query, near, addresses) {
    await loadMapKit();
    const options: mapkit.SearchAutocompleteOptions = {
      includeAddresses: addresses, includePointsOfInterest: true, includeQueries: false,
    };
    if (near) options.coordinate = new mapkit.Coordinate(near.lat, near.lng);
    const data = await timed<mapkit.SearchAutocompleteResponse>((done) =>
      new mapkit.Search().autocomplete(query, done, options));
    return data.results
      // Results without a coordinate are search phrases, not places.
      .filter((r) => r.coordinate)
      .map((r) => ({ title: r.displayLines[0] ?? '', subtitle: r.displayLines.slice(1).join(', '), ref: r }));
  },
  async resolve(s) {
    await loadMapKit();
    const data = await timed<{ places: mapkit.Place[] }>((done) =>
      new mapkit.Search().search(s.ref as mapkit.SearchAutocompleteResult, done));
    const p = data.places[0] as (mapkit.Place & { telephone?: string; urls?: string[] }) | undefined;
    if (!p) throw new Error("Apple Maps couldn't open that result.");
    return {
      name: p.name || s.title, address: p.formattedAddress || s.subtitle,
      lat: p.coordinate.latitude, lng: p.coordinate.longitude,
      phone: p.telephone ?? '', url: safeUrl(p.urls?.[0]), type: CATEGORY[String(p.pointOfInterestCategory)] ?? null,
    };
  },
  async minutes(from, to, mode) {
    await loadMapKit();
    const T = mapkit.Directions.Transport;
    const data = await timed<mapkit.EtaResponse>((done) =>
      new mapkit.Directions().eta({
        origin: new mapkit.Coordinate(from.lat, from.lng),
        destinations: to.map((d) => new mapkit.Coordinate(d.lat, d.lng)),
        transportType: mode === 'walk' ? T.Walking : T.Automobile,
      } as mapkit.EtaRequestOptions, done));
    if (data.etas.length !== to.length) throw new Error('Incomplete travel times.');
    return data.etas.map((e) => (Number.isFinite(e.expectedTravelTime) ? e.expectedTravelTime / 60 : null));
  },
};

export const maps: MapsProvider = DEMO ? demoMaps : appleMaps;

// ---- Where am I ----

let lastFix: { point: Point; at: number } | null = null;
export async function whereAmI(): Promise<Point> {
  if (DEMO) return { lat: 37.7793, lng: -122.4193 };
  if (lastFix && Date.now() - lastFix.at < 120000) return lastFix.point;
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('This device has no location service.'));
    navigator.geolocation.getCurrentPosition(
      (p) => {
        lastFix = { point: { lat: p.coords.latitude, lng: p.coords.longitude }, at: Date.now() };
        resolve(lastFix.point);
      },
      (e) => reject(new Error(e.code === e.PERMISSION_DENIED
        ? 'Location is turned off for this app. On iPhone: Settings > Privacy & Security > Location Services > Safari Websites.'
        : "Couldn't get your location. Try again in a moment.")),
      { maximumAge: 120000, timeout: 10000 },
    );
  });
}

/** Best available hint for "near me" search ranking. Never blocks for long, never fails. */
export async function searchHint(): Promise<Point | null> {
  const home = getState().settings.home;
  return Promise.race([
    whereAmI().catch(() => home),
    new Promise<Point | null>((r) => setTimeout(() => r(lastFix?.point ?? home), 2500)),
  ]);
}

// ---- Travel times ----

const cache = new Map<string, { trip: Trip | null; at: number }>();
const FRESH = 10 * 60000;

/** Minutes to each place, keyed by id. Null means there's no route. Falls back to a distance-based guess. */
export async function trips(from: Point, places: { id: string; lat: number | null; lng: number | null }[], mode: Mode) {
  const out = new Map<string, Trip | null>();
  const need: { id: string; key: string; lat: number; lng: number }[] = [];
  for (const p of places) {
    if (p.lat === null || p.lng === null) continue;
    const key = [mode, from.lat.toFixed(3), from.lng.toFixed(3), p.lat, p.lng].join();
    const hit = cache.get(key);
    if (hit && Date.now() - hit.at < FRESH) out.set(p.id, hit.trip);
    else need.push({ id: p.id, key, lat: p.lat, lng: p.lng });
  }
  const batches: (typeof need)[] = [];
  for (let i = 0; i < need.length; i += 10) batches.push(need.slice(i, i + 10));
  await Promise.all(batches.map(async (batch) => {
    try {
      if (!MAPS_READY) throw new Error('no maps');
      const minutes = await maps.minutes(from, batch, mode);
      batch.forEach((p, i) => {
        const m = minutes[i];
        const trip = m === null ? null : { minutes: Math.round(m), approx: false };
        cache.set(p.key, { trip, at: Date.now() });
        out.set(p.id, trip);
      });
    } catch {
      for (const p of batch) out.set(p.id, { minutes: Math.round(guessMinutes(kmBetween(from, p), mode)), approx: true });
    }
  }));
  return out;
}

export function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

export const directionsUrl = (p: { name: string; address: string }) =>
  `https://maps.apple.com/?daddr=${encodeURIComponent(p.address || p.name)}`;
