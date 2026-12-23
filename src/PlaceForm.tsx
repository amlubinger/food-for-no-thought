import { useState } from 'react';
import { kmBetween } from './decide';
import type { Found } from './maps';
import type { Entry } from './records';
import { ReviewFields, blankReview, type Draft } from './ReviewForm';
import { fresh, put, setSettings, useStore } from './store';
import { ATTIRE, CUISINES, MEALS, SERVICE, TYPES, type Place } from './types';
import { Chips, PlaceSearch, Segments } from './ui';

const CUISINE_WORDS: [RegExp, string][] = [
  [/ramen|izakaya|udon|soba|yakitori/i, 'Japanese'], [/sushi/i, 'Sushi'], [/pizz/i, 'Pizza'], [/taco|taquer|cantina|burrito/i, 'Mexican'],
  [/trattoria|osteria|pasta|ristorante/i, 'Italian'], [/thai/i, 'Thai'], [/ph[oở]\b|banh mi|bánh mì/i, 'Vietnamese'], [/burger/i, 'Burgers'],
  [/bbq|barbe|smokehouse/i, 'BBQ'], [/dim sum|dumpling|szechuan|sichuan/i, 'Chinese'], [/kore|kbbq/i, 'Korean'], [/curry|tandoor|masala|india/i, 'Indian'],
  [/coffee|caf[eé]|espresso|\btea\b|roaster/i, 'Coffee & tea'], [/ice cream|gelat|donut|dessert|cr[eê]pe/i, 'Sweets'], [/steak/i, 'Steakhouse'],
  [/oyster|seafood|fish/i, 'Seafood'], [/bistro|brasserie/i, 'French'], [/deli\b|sandwich/i, 'Sandwiches'],
];
const TYPICAL: Record<string, Partial<Place>> = {
  Cafe: { meals: ['Breakfast', 'Snack'], cuisines: ['Coffee & tea'], service: ['Eat there', 'Takeout'] },
  Bakery: { meals: ['Breakfast', 'Snack'], cuisines: ['Sweets'], service: ['Takeout'] },
  Dessert: { meals: ['Dessert'], cuisines: ['Sweets'], service: ['Eat there', 'Takeout'] },
  Bar: { meals: ['Drinks'], service: ['Eat there'] },
};

export function PlaceForm({ existing, entries, onDone, onOpen }: {
  existing?: Place;
  entries: Entry[];
  onDone: (id: string) => void;
  onOpen: (id: string) => void;
}) {
  const { settings } = useStore();
  const [p, setP] = useState<Place>(() => existing ?? {
    ...fresh(), kind: 'place', name: '', address: '', lat: null, lng: null, phone: '', url: '', type: '', cuisines: [],
    meals: [], attire: ['Casual'], service: [], price: 0, been: false, note: '',
  });
  const [manual, setManual] = useState(Boolean(existing));
  const [typed, setTyped] = useState('');
  const [custom, setCustom] = useState('');
  const [review, setReview] = useState<Draft>(() => blankReview(settings.me));
  const [tried, setTried] = useState(false);
  const set = (patch: Partial<Place>) => setP((old) => ({ ...old, ...patch }));

  /** Fill in likely answers, but only where nothing has been chosen yet. */
  const setType = (type: string) => setP((old) => {
    const t = TYPICAL[type] ?? {};
    const fill = (k: 'meals' | 'cuisines' | 'service') => (old[k].length ? old[k] : t[k] ?? []);
    return { ...old, type, meals: fill('meals'), cuisines: fill('cuisines'), service: fill('service') };
  });
  const found = ({ type, ...f }: Found) => {
    const guess = CUISINE_WORDS.find(([re]) => re.test(f.name))?.[1];
    setP((old) => ({ ...old, ...f, cuisines: old.cuisines.length || !guess ? old.cuisines : [guess] }));
    if (type) setType(type);
    setManual(true);
  };

  const twin = existing || !p.name ? undefined : entries.find(({ place: o }) =>
    o.name.toLowerCase() === p.name.trim().toLowerCase() &&
    (o.lat === null || o.lng === null || p.lat === null || p.lng === null || kmBetween({ lat: o.lat, lng: o.lng }, { lat: p.lat, lng: p.lng }) < 0.2));

  const reviewing = p.been && !existing;
  const gaps = {
    name: !p.name.trim(), type: !p.type, cuisines: !p.cuisines.length, meals: !p.meals.length,
    attire: !p.attire.length, service: !p.service.length, by: reviewing && review.rating > 0 && !review.by.trim(),
  };
  const incomplete = Object.values(gaps).some(Boolean);

  const save = () => {
    setTried(true);
    if (incomplete) return;
    const place = { ...p, name: p.name.trim(), address: p.address.trim() };
    if (reviewing && review.rating > 0) {
      const by = review.by.trim();
      put(place, { ...fresh(), kind: 'review', placeId: p.id, ...review, by });
      if (!settings.me) setSettings({ me: by });
    } else put(place);
    onDone(p.id);
  };

  if (!manual) {
    return (
      <>
        <PlaceSearch label="What's it called?" placeholder="Name, plus the area if it's common" onFound={found} onText={setTyped} />
        <button type="button" className="plain" onClick={() => { set({ name: typed.trim() }); setManual(true); }}>
          Enter it by hand instead
        </button>
      </>
    );
  }

  const cuisines = [...new Set([...CUISINES, ...entries.flatMap((e) => e.place.cuisines), ...p.cuisines])].sort();
  const addCustom = () => {
    const c = custom.trim();
    if (c && !p.cuisines.includes(c)) set({ cuisines: [...p.cuisines, c] });
    setCustom('');
  };
  return (
    <form onSubmit={(e) => { e.preventDefault(); save(); }}>
      <div className="field">
        <label htmlFor="name">Name{tried && gaps.name && <span className="missing">needed</span>}</label>
        <input id="name" value={p.name} onChange={(e) => set({ name: e.target.value })} />
      </div>
      <div className="field">
        <label htmlFor="address">Address</label>
        <input id="address" value={p.address} onChange={(e) => set({ address: e.target.value, lat: null, lng: null })} />
        {p.lat === null && <p className="hint">Not matched to the map, so travel-time filters will skip this place.</p>}
        <button type="button" className="plain" onClick={() => setManual(false)}>{p.lat === null ? 'Find it on the map' : 'Wrong place? Search again'}</button>
      </div>
      {twin && (
        <p className="notice">You already have {twin.place.name} saved. <button type="button" className="plain" onClick={() => onOpen(twin.place.id)}>Open it</button></p>
      )}
      <Segments label="Have you been?" value={p.been ? 'been' : 'want'} onChange={(v) => set({ been: v === 'been' })}
        options={[['want', 'Want to try'], ['been', 'Already been']]} />
      {reviewing && <ReviewFields draft={review} onChange={setReview} optional missingName={tried && gaps.by} />}
      <Chips label="Type of place" options={TYPES} single value={p.type ? [p.type] : []} onChange={([t]) => (t ? setType(t) : set({ type: '' }))} missing={tried && gaps.type} />
      <Chips label="Cuisine" options={cuisines} value={p.cuisines} onChange={(v) => set({ cuisines: v })} missing={tried && gaps.cuisines} />
      <div className="inline">
        <input aria-label="Another cuisine" placeholder="Another cuisine" value={custom} onChange={(e) => setCustom(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addCustom(); } }} />
        <button type="button" className="secondary" disabled={!custom.trim()} onClick={addCustom}>Add cuisine</button>
      </div>
      <Chips label="Good for" options={MEALS} value={p.meals} onChange={(v) => set({ meals: v })} missing={tried && gaps.meals} />
      <Chips label="How you can eat" options={SERVICE} value={p.service} onChange={(v) => set({ service: v })} missing={tried && gaps.service} />
      <Chips label="What you could wear" options={ATTIRE} value={p.attire} onChange={(v) => set({ attire: v })} missing={tried && gaps.attire} />
      <Chips label="Price (optional)" options={[1, 2, 3, 4]} single value={p.price ? [p.price] : []} onChange={([v]) => set({ price: v ?? 0 })} format={(n) => '$'.repeat(n)} />
      <div className="field">
        <label htmlFor="note">Notes (optional)</label>
        <textarea id="note" rows={3} value={p.note} placeholder="Who recommended it, what to order" onChange={(e) => set({ note: e.target.value })} />
      </div>
      <div className="savebar">
        {tried && incomplete && <p className="problem" role="alert">A few answers are missing. They're marked above.</p>}
        <button className="primary">{existing ? 'Save changes' : 'Save place'}</button>
      </div>
    </form>
  );
}

