import { useEffect, useRef, useState } from 'react';
import { HAS_APPLE_MAP, loadMapKit } from './maps';
import type { Entry } from './records';
import { Segments, Stars } from './ui';

export type Status = 'want' | 'been' | 'all';

export function Row({ entry, rank, side, onOpen }: { entry: Entry; rank?: number; side?: string; onOpen: () => void }) {
  const { place: p, rating } = entry;
  return (
    <li>
      <button type="button" className="row" onClick={onOpen}>
        {rank !== undefined && <span className="rank">{rank}</span>}
        <span className="row-main">
          <b>{p.name}</b>
          <span>{[p.type, ...p.cuisines.slice(0, 2), '$'.repeat(p.price)].filter(Boolean).join(', ')}</span>
        </span>
        <span className="row-side">{rating !== null && <Stars value={rating} />}{side && <span>{side}</span>}</span>
      </button>
    </li>
  );
}

export function PlacesTab({ entries, status, setStatus, onOpen, onAdd }: {
  entries: Entry[];
  status: Status;
  setStatus: (s: Status) => void;
  onOpen: (id: string) => void;
  onAdd: () => void;
}) {
  const [query, setQuery] = useState('');
  const [view, setView] = useState<'list' | 'map'>('list');
  const q = query.trim().toLowerCase();
  const shown = entries
    .filter((e) => status === 'all' || (status === 'been') === e.been)
    .filter(({ place: p }) => !q || [p.name, p.address, p.type, p.note, ...p.cuisines].join(' ').toLowerCase().includes(q))
    .sort((a, b) => status === 'been'
      ? (b.rating ?? 0) - (a.rating ?? 0) || a.place.name.localeCompare(b.place.name)
      : b.place.createdAt - a.place.createdAt);
  return (
    <>
      <h1>Places</h1>
      <Segments label="Show" value={status} onChange={setStatus} options={[['want', 'Want to try'], ['been', 'Been'], ['all', 'All']]} />
      <div className="inline">
        <input type="search" aria-label="Search your places" placeholder="Search your places" value={query} onChange={(e) => setQuery(e.target.value)} />
        {HAS_APPLE_MAP && <button type="button" className="secondary" onClick={() => setView(view === 'map' ? 'list' : 'map')}>{view === 'map' ? 'List' : 'Map'}</button>}
      </div>
      {shown.length === 0 && (
        <div className="empty">
          <p>{q ? `Nothing saved matches “${query.trim()}”.` : status === 'been' ? 'Places move here once you mark them as been or review them.' : 'Heard about somewhere good? Save it here.'}</p>
          {!q && status !== 'been' && <button type="button" className="primary" onClick={onAdd}>Add a place</button>}
        </div>
      )}
      {view === 'map' ? <PlacesMap entries={shown} onOpen={onOpen} /> : (
        <ol className="rows">
          {shown.map((e, i) => (
            <Row key={e.place.id} entry={e} rank={status === 'been' && !q && e.rating !== null ? i + 1 : undefined} onOpen={() => onOpen(e.place.id)} />
          ))}
        </ol>
      )}
    </>
  );
}

export function PlacesMap({ entries, highlight, onOpen }: {
  entries: Entry[];
  /** A place to show in gold, such as the current pick. */
  highlight?: string;
  onOpen: (id: string) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<mapkit.Map | null>(null);
  const [failed, setFailed] = useState(false);
  const open = useRef(onOpen);
  open.current = onOpen;
  useEffect(() => {
    let m: mapkit.Map | undefined;
    let gone = false;
    loadMapKit().then(() => {
      if (gone) return;
      m = new mapkit.Map(box.current!, { showsUserLocationControl: true });
      setMap(m);
    }).catch(() => setFailed(true));
    return () => { gone = true; m?.destroy(); };
  }, []);
  const key = [highlight, ...entries.map((e) => `${e.place.id}:${e.place.updatedAt}:${e.been}`).sort()].join();
  useEffect(() => {
    if (!map) return;
    map.removeAnnotations(map.annotations);
    const pins = entries.flatMap(({ place: p, been }) => {
      if (p.lat === null || p.lng === null) return [];
      const a = new mapkit.MarkerAnnotation(new mapkit.Coordinate(p.lat, p.lng), { title: p.name, color: p.id === highlight ? '#e5a100' : been ? '#0f5c46' : '#d9542b' });
      a.addEventListener('select', () => { a.selected = false; open.current(p.id); });
      return [a];
    });
    if (pins.length) map.showItems(pins, {
      padding: new mapkit.Padding(50, 40, 40, 40),
      // A lone pin would otherwise fill the map with one street corner.
      minimumSpan: new mapkit.CoordinateSpan(0.02, 0.02),
    });
  }, [map, key]);
  return failed ? <p className="problem">The map couldn't load. Check your connection.</p> : <div ref={box} className="map" />;
}
