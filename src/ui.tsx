import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { MAPS_READY, maps, searchHint, useDebounced, type Found, type Suggestion } from './maps';

export function Chips<T extends string | number>({ label, options, value, onChange, single, format, missing }: {
  label: string;
  options: readonly T[];
  value: T[];
  onChange: (v: T[]) => void;
  single?: boolean;
  format?: (v: T) => string;
  missing?: boolean;
}) {
  const toggle = (o: T) => {
    if (value.includes(o)) onChange(value.filter((v) => v !== o));
    else onChange(single ? [o] : [...value, o]);
  };
  return (
    <fieldset className="field">
      <legend>{label}{missing && <span className="missing">pick one</span>}</legend>
      <div className="chips">
        {options.map((o) => (
          <button type="button" key={o} className="chip" aria-pressed={value.includes(o)} onClick={() => toggle(o)}>
            {format ? format(o) : o}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

export function Segments<T extends string>({ label, options, value, onChange }: {
  label: string;
  options: readonly (readonly [T, string])[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className="segments" role="group" aria-label={label}>
      {options.map(([v, text]) => (
        <button type="button" key={v} aria-pressed={v === value} onClick={() => onChange(v)}>{text}</button>
      ))}
    </div>
  );
}

export function Stars({ value }: { value: number }) {
  return (
    <span className="stars" role="img" aria-label={`${value.toFixed(1)} out of 5`}>
      <span aria-hidden="true">★</span> {value.toFixed(1)}
    </span>
  );
}

export function StarPicker({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  return (
    <div className="starpicker" role="group" aria-label="Rating">
      {[1, 2, 3, 4, 5].map((n) => (
        <button type="button" key={n} aria-label={`${n} star${n > 1 ? 's' : ''}`} aria-pressed={n === value}
          className={n <= value ? 'lit' : ''} onClick={() => onChange(n)}>★</button>
      ))}
    </div>
  );
}

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const d = ref.current!;
    if (!d.open) d.showModal();
    document.documentElement.classList.add('locked');
    return () => document.documentElement.classList.remove('locked');
  }, []);
  return (
    <dialog ref={ref} className="sheet" aria-labelledby={id} onCancel={(e) => { e.preventDefault(); onClose(); }}>
      <header>
        <h2 id={id}>{title}</h2>
        <button type="button" className="plain" onClick={onClose}>Close</button>
      </header>
      <div className="sheet-body">{children}</div>
    </dialog>
  );
}

/** Type a name, pick the match, get the full name and address back. */
export function PlaceSearch({ label, placeholder, addresses = false, onFound, onText }: {
  label: string;
  placeholder: string;
  addresses?: boolean;
  onFound: (f: Found) => void;
  onText?: (t: string) => void;
}) {
  const [text, setText] = useState('');
  const [results, setResults] = useState<Suggestion[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const query = useDebounced(text.trim(), 300);
  const id = useId();

  useEffect(() => {
    setError('');
    if (!MAPS_READY || query.length < 2) {
      setResults(null);
      return;
    }
    let stale = false;
    setBusy(true);
    searchHint()
      .then((near) => maps.suggest(query, near, addresses))
      .then((r) => { if (!stale) setResults(r); })
      .catch(() => { if (!stale) { setResults(null); setError("Map search isn't answering. Check your connection and try again."); } })
      .finally(() => { if (!stale) setBusy(false); });
    return () => { stale = true; };
  }, [query, addresses]);

  const choose = async (s: Suggestion) => {
    setBusy(true);
    setError('');
    try {
      onFound(await maps.resolve(s));
    } catch {
      setError("Couldn't open that result. Try again, or pick another.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input id={id} type="search" value={text} placeholder={placeholder} autoComplete="off" autoCorrect="off" enterKeyHint="search"
        onChange={(e) => { setText(e.target.value); onText?.(e.target.value); }} />
      <div aria-live="polite">
        {!MAPS_READY && <p className="hint">Map search isn't set up yet, so names won't be looked up.</p>}
        {error && <p className="problem">{error}</p>}
        {busy && !results && <p className="hint">Searching…</p>}
        {results?.length === 0 && <p className="hint">No matches. Try adding the street or city.</p>}
      </div>
      {results && results.length > 0 && (
        <ul className="results">
          {results.map((s, i) => (
            <li key={i}><button type="button" disabled={busy} onClick={() => choose(s)}><b>{s.title}</b><span>{s.subtitle}</span></button></li>
          ))}
        </ul>
      )}
    </div>
  );
}
