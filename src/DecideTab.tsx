import { useEffect, useMemo, useRef, useState } from 'react';
import { matches, NO_FILTERS, pick, withinTime, type Filters, type Trip } from './decide';
import { directionsUrl, HAS_APPLE_MAP, trips, whereAmI } from './maps';
import { PlacesMap, Row } from './PlacesTab';
import type { Entry } from './records';
import { useStore } from './store';
import { ATTIRE, MEALS, SERVICE, TYPES } from './types';
import { Chips, PlaceSearch, Segments, Stars } from './ui';

const TIMES = [5, 10, 15, 20, 25, 30, 40, 50, 60, 75, 90, 120];

export function DecideTab({ entries, filters: f, setFilters, onOpen, onSettings }: {
  entries: Entry[];
  filters: Filters;
  setFilters: (f: Filters) => void;
  onOpen: (id: string) => void;
  onSettings: () => void;
}) {
  const { settings } = useStore();
  const set = (patch: Partial<Filters>) => setFilters({ ...f, ...patch });
  const [times, setTimes] = useState<{ key: string; map: Map<string, Trip | null> } | null>(null);
  const [problem, setProblem] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [skipped, setSkipped] = useState<ReadonlySet<string>>(new Set());
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [mapOpen, setMapOpen] = useState(false);

  const candidates = useMemo(() => entries.filter((e) => matches(e, f)), [entries, f]);
  const fixed = f.origin === 'home' ? settings.home : f.origin === 'other' ? f.other : null;
  const needsTimes = f.origin === 'here' || fixed !== null;
  const key = needsTimes
    ? [f.origin, fixed?.lat, fixed?.lng, f.mode, attempt, ...candidates.map((e) => `${e.place.id}${e.place.lat},${e.place.lng}`)].join('|')
    : '';

  useEffect(() => {
    setProblem('');
    if (!key) return;
    let stale = false;
    (async () => {
      try {
        const map = await trips(fixed ?? (await whereAmI()), candidates.map((e) => e.place), f.mode);
        if (!stale) setTimes({ key, map });
      } catch (e) {
        if (!stale) setProblem((e as Error).message);
      }
    })();
    return () => { stale = true; };
    // `key` stands for every input used above.
  }, [key]);

  const ready = !key || times?.key === key;
  const badRange = f.minTime !== null && f.maxTime !== null && f.minTime > f.maxTime;
  const timed = needsTimes && (f.minTime !== null || f.maxTime !== null);
  const trip = (e: Entry) => (key && ready ? times?.map.get(e.place.id) : undefined);
  const results = !ready || badRange ? [] : candidates
    .filter((e) => !timed || withinTime(trip(e), f))
    .sort((a, b) => (trip(a)?.minutes ?? Infinity) - (trip(b)?.minutes ?? Infinity) || a.place.name.localeCompare(b.place.name));
  const unplaced = timed && ready ? candidates.filter((e) => e.place.lat === null).length : 0;
  const anyApprox = results.some((e) => trip(e)?.approx);
  const showTrip = (t: Trip | null | undefined) => (t ? `${t.approx ? 'about ' : ''}${t.minutes} min` : key ? 'no travel time' : undefined);

  const picked = results.find((e) => e.place.id === pickedId && !skipped.has(e.place.id)) ?? null;
  const remaining = results.filter((e) => !skipped.has(e.place.id));
  const left = remaining.length;
  // Keep the last pins up while travel times load, so the map doesn't blink empty.
  const pins = useRef(remaining);
  if (ready) pins.current = remaining;
  const offMap = remaining.filter((e) => e.place.lat === null).length;
  const cuisines = [...new Set(entries.flatMap((e) => e.place.cuisines))].sort();
  const count = f.types.length + f.cuisines.length + f.meals.length + f.attire.length + f.service.length + f.prices.length +
    (f.minRating ? 1 : 0) + (f.status !== 'any' ? 1 : 0) + (f.origin !== 'any' ? 1 : 0);

  const time = (label: string, none: string, value: number | null, onChange: (v: number | null) => void) => (
    <label className="field">{label}
      <select value={value ?? ''} onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}>
        <option value="">{none}</option>
        {TIMES.map((t) => <option key={t} value={t}>{t} min</option>)}
      </select>
    </label>
  );

  if (!entries.length) return (<><h1>Decide</h1><div className="empty"><p>Save a few places first, then come here when neither of you can choose.</p></div></>);
  return (
    <>
      <h1>Decide</h1>
      <section className="pick" aria-live="polite">
        {picked ? (
          <>
            <p>How about</p>
            <h2>{picked.place.name}</h2>
            <p className="summary">
              <span>{[picked.place.type, ...picked.place.cuisines, '$'.repeat(picked.place.price)].filter(Boolean).join(', ')}</span>
              {picked.rating !== null && <Stars value={picked.rating} />}
              {trip(picked) && <span>{showTrip(trip(picked))}</span>}
            </p>
            <div className="actions">
              <a className="primary" href={directionsUrl(picked.place)} target="_blank" rel="noreferrer">Let's go</a>
              <button type="button" className="secondary" onClick={() => {
                const next = new Set(skipped).add(picked.place.id);
                setSkipped(next);
                setPickedId(pick(results, next)?.place.id ?? null);
              }}>Not this time</button>
              <button type="button" className="secondary" onClick={() => onOpen(picked.place.id)}>Details</button>
            </div>
          </>
        ) : (
          <>
            <h2>{!ready && !problem ? 'Checking travel times…' : left ? `${left} ${left === 1 ? 'place fits' : 'places fit'}` : results.length ? "You've passed on all of them" : 'Nothing fits'}</h2>
            {left > 0 && <button type="button" className="primary wide" onClick={() => setPickedId(pick(results, skipped)?.place.id ?? null)}>Pick for us</button>}
            {ready && !results.length && !problem && <p>Loosen a filter or two below.</p>}
          </>
        )}
        {skipped.size > 0 && <button type="button" className="plain" onClick={() => { setSkipped(new Set()); setPickedId(null); }}>Bring back the {skipped.size} you passed on</button>}
        {HAS_APPLE_MAP && (
          <button type="button" className="plain" aria-expanded={mapOpen} onClick={() => setMapOpen(!mapOpen)}>{mapOpen ? 'Hide map' : 'Show on a map'}</button>
        )}
      </section>
      {mapOpen && (
        <div className="decide-map">
          <PlacesMap entries={pins.current} highlight={picked?.place.id} onOpen={onOpen} />
          {offMap > 0 && <p className="hint">{offMap} {offMap === 1 ? "place isn't" : "places aren't"} matched to the map, so {offMap === 1 ? "it's" : "they're"} not shown.</p>}
        </div>
      )}

      <div className="filters-head"><h3>Filters</h3>{count > 0 && <button type="button" className="plain" onClick={() => setFilters(NO_FILTERS)}>Clear all</button>}</div>
      <Segments label="Been there?" value={f.status} onChange={(status) => set({ status })} options={[['any', 'Anywhere'], ['want', 'Somewhere new'], ['been', 'Been before']]} />
      <Chips label="Meal" options={MEALS} value={f.meals} onChange={(meals) => set({ meals })} />
      <Chips label="Eating there or taking it home" options={SERVICE} value={f.service} onChange={(service) => set({ service })} />
      <fieldset className="field">
        <legend>Travel time from</legend>
        <Segments label="Travel time from" value={f.origin} onChange={(origin) => set({ origin })}
          options={[['any', 'Any'], ['here', 'Here'], ['home', 'Home'], ['other', 'Address']]} />
        {f.origin === 'home' && !settings.home && <p className="notice">No home address saved yet. <button type="button" className="plain" onClick={onSettings}>Add it in Settings</button></p>}
        {f.origin === 'other' && (f.other
          ? <p className="notice">From {f.other.address || f.other.name}. <button type="button" className="plain" onClick={() => set({ other: null })}>Change</button></p>
          : <PlaceSearch label="Starting address" placeholder="Address or landmark" addresses onFound={({ name, address, lat, lng }) => set({ other: { name, address, lat, lng } })} />)}
        {needsTimes && (
          <>
            <Segments label="Getting there by" value={f.mode} onChange={(mode) => set({ mode })} options={[['drive', 'Driving'], ['walk', 'Walking']]} />
            <div className="pair">
              {time('At least', 'No minimum', f.minTime, (minTime) => set({ minTime }))}
              {time('At most', 'No maximum', f.maxTime, (maxTime) => set({ maxTime }))}
            </div>
          </>
        )}
        {badRange && <p className="problem">The minimum is longer than the maximum.</p>}
        {problem && <p className="problem">{problem} <button type="button" className="plain" onClick={() => setAttempt(attempt + 1)}>Try again</button></p>}
        {unplaced > 0 && <p className="hint">{unplaced} {unplaced === 1 ? "place isn't" : "places aren't"} matched to the map, so {unplaced === 1 ? "it's" : "they're"} left out.</p>}
        {anyApprox && <p className="hint">“About” times are estimated from distance because Apple Maps isn't available right now.</p>}
      </fieldset>
      <Chips label="Type of place" options={TYPES} value={f.types} onChange={(types) => set({ types })} />
      {cuisines.length > 0 && <Chips label="Cuisine" options={cuisines} value={f.cuisines} onChange={(v) => set({ cuisines: v })} />}
      <Chips label="What we're wearing" options={ATTIRE} value={f.attire} onChange={(attire) => set({ attire })} />
      <Chips label="Price" options={[1, 2, 3, 4]} value={f.prices} onChange={(prices) => set({ prices })} format={(n) => '$'.repeat(n)} />
      <Chips label="Rated at least" options={[3, 4, 4.5]} single value={f.minRating ? [f.minRating] : []} onChange={([v]) => set({ minRating: v ?? 0 })} format={(n) => `${n} ★`} />

      {results.length > 0 && (
        <>
          <h3>Everything that fits</h3>
          <ol className="rows">{results.map((e) => <Row key={e.place.id} entry={e} side={showTrip(trip(e))} onOpen={() => onOpen(e.place.id)} />)}</ol>
        </>
      )}
    </>
  );
}
