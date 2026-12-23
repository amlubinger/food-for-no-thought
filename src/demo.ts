import { guessMinutes, kmBetween } from './decide';
import type { Found, MapsProvider } from './maps';
import { isoDate } from './records';
import { fresh, getState, put } from './store';
import type { Place, Review } from './types';

/** Open the app with ?demo to try it with made-up places and a pretend map search. Uses separate storage. */
const spot = (name: string, address: string, lat: number, lng: number, type: string | null): Found => ({
  name, address, lat, lng, type, phone: '+1 555 0100', url: '',
});
const DIRECTORY = [
  spot('Juniper & Rye Cafe', '12 Sample St, San Francisco, CA', 37.7765, -122.4241, 'Cafe'),
  spot('Little Lantern Ramen', '88 Example Ave, San Francisco, CA', 37.7852, -122.4297, 'Restaurant'),
  spot('Tortilla Moon Taqueria', '301 Placeholder Rd, San Francisco, CA', 37.7599, -122.4148, 'Restaurant'),
  spot('Harbor Oyster House', '5 Demo Pier, Sausalito, CA', 37.8591, -122.4853, 'Restaurant'),
  spot('Sesame Street Bakery Co.', '40 Sample St, Oakland, CA', 37.8044, -122.2712, 'Bakery'),
  spot('Pepper Tree Pizza', '77 Example Ave, San Francisco, CA', 37.7694, -122.4862, 'Restaurant'),
  spot('1 Demo Plaza', '1 Demo Plaza, San Francisco, CA', 37.7955, -122.3937, null),
];

export const demoMaps: MapsProvider = {
  async suggest(q, _near, addresses) {
    const s = q.toLowerCase();
    return DIRECTORY.filter((d) => (addresses || d.type) && `${d.name} ${d.address}`.toLowerCase().includes(s))
      .map((d) => ({ title: d.name, subtitle: d.address, ref: d }));
  },
  async resolve(s) {
    return s.ref as Found;
  },
  async minutes(from, to, mode) {
    return to.map((d) => guessMinutes(kmBetween(from, d), mode));
  },
};

export function seedDemo() {
  if (getState().records.size) return;
  const place = (i: number, more: Partial<Place>): Place => {
    const { type, ...d } = DIRECTORY[i];
    return {
      ...fresh(), kind: 'place', ...d, type: type ?? 'Restaurant', cuisines: [], meals: ['Lunch', 'Dinner'],
      attire: ['Casual', 'Smart casual'], service: ['Eat there'], price: 2, been: false, note: '', ...more,
    };
  };
  const review = (p: Place, by: string, rating: number, note: string): Review => ({
    ...fresh(), kind: 'review', placeId: p.id, by, rating, note, again: 'yes', date: isoDate(new Date(Date.now() - 6 * 864e5)),
  });
  const ramen = place(1, { cuisines: ['Japanese'], attire: ['Comfy', 'Casual', 'Smart casual'] });
  const pizza = place(5, { cuisines: ['Pizza', 'Italian'], service: ['Eat there', 'Takeout'], attire: ['Comfy', 'Casual'], been: true });
  const oysters = place(3, { cuisines: ['Seafood'], price: 4, attire: ['Smart casual', 'Dressy'], note: 'Save for an anniversary' });
  const tacos = place(2, { cuisines: ['Mexican'], price: 1, service: ['Eat there', 'Takeout'], attire: ['Comfy', 'Casual'], been: true });
  put(
    ramen, pizza, oysters, tacos,
    review(pizza, 'Sam', 5, 'Get the mushroom one.'), review(pizza, 'Alex', 4, 'Loud, but worth it.'),
    review(tacos, 'Sam', 4, 'Al pastor!'),
  );
}
