import { useEffect, useMemo, useState } from 'react';
import { DecideTab } from './DecideTab';
import { NO_FILTERS } from './decide';
import { PlaceForm } from './PlaceForm';
import { PlacesTab, type Status } from './PlacesTab';
import { PlaceView } from './PlaceView';
import { entries as toEntries } from './records';
import { ReviewForm } from './ReviewForm';
import { SettingsTab } from './SettingsTab';
import { useStore } from './store';
import { startSync, SYNC_READY } from './sync';
import type { Review } from './types';
import { Sheet } from './ui';

type Tab = 'places' | 'decide' | 'settings';
type Open = { is: 'add' } | { is: 'view' | 'edit'; id: string } | { is: 'review'; id: string; review?: Review } | null;

export function App() {
  const { records, settings, saveFailed } = useStore();
  const entries = useMemo(() => toEntries(records), [records]);
  const [tab, setTab] = useState<Tab>('places');
  const [open, setOpen] = useState<Open>(null);
  const [status, setStatus] = useState<Status>('want');
  const [filters, setFilters] = useState(NO_FILTERS);

  useEffect(() => (SYNC_READY && settings.code ? startSync(settings.code) : undefined), [settings.code]);
  useEffect(() => { scrollTo(0, 0); }, [tab]);

  const entry = open && 'id' in open ? entries.find((e) => e.place.id === open.id) : undefined;
  const view = (id: string) => setOpen({ is: 'view', id });
  const close = () => setOpen(null);

  const tabButton = (id: Tab, label: string, path: string) => (
    <button type="button" aria-current={tab === id ? 'page' : undefined} onClick={() => setTab(id)}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d={path} /></svg>{label}
    </button>
  );

  return (
    <>
      <main>
        {saveFailed && <p className="problem" role="alert">This phone wouldn't save your last change. Free up some storage, then save a backup from Settings.</p>}
        {tab === 'places' && <PlacesTab entries={entries} status={status} setStatus={setStatus} onOpen={view} onAdd={() => setOpen({ is: 'add' })} />}
        {tab === 'decide' && <DecideTab entries={entries} filters={filters} setFilters={setFilters} onOpen={view} onSettings={() => setTab('settings')} />}
        {tab === 'settings' && <SettingsTab />}
      </main>
      <nav aria-label="Main">
        {tabButton('places', 'Places', 'M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.800 12 21 12 21zM12 12a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z')}
        {tabButton('decide', 'Decide', 'M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM8.500 8.500h.01M15.500 15.500h.01M12 12h.01')}
        {tabButton('settings', 'Settings', 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4')}
        <button type="button" className="add" onClick={() => setOpen({ is: 'add' })}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>Add
        </button>
      </nav>

      {open?.is === 'add' && (
        <Sheet title="Add a place" onClose={close}><PlaceForm entries={entries} onDone={view} onOpen={view} /></Sheet>
      )}
      {open?.is === 'view' && entry && (
        <Sheet key={open.id} title={entry.place.name} onClose={close}>
          <PlaceView entry={entry} onDeleted={close} onEdit={() => setOpen({ is: 'edit', id: open.id })} onReview={(review) => setOpen({ is: 'review', id: open.id, review })} />
        </Sheet>
      )}
      {open?.is === 'edit' && entry && (
        <Sheet title="Edit place" onClose={() => view(open.id)}><PlaceForm existing={entry.place} entries={entries} onDone={view} onOpen={view} /></Sheet>
      )}
      {open?.is === 'review' && entry && (
        <Sheet title={`Review ${entry.place.name}`} onClose={() => view(open.id)}><ReviewForm place={entry.place} existing={open.review} onDone={() => view(open.id)} /></Sheet>
      )}
    </>
  );
}
