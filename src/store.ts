import { useSyncExternalStore } from 'react';
import { merge, newId, normalize } from './records';
import type { Rec, Settings } from './types';

export const DEMO = new URLSearchParams(location.search).has('demo');
const PREFIX = DEMO ? 'food-for-no-thought-demo' : 'food-for-no-thought';

interface State {
  records: Map<string, Rec>;
  settings: Settings;
  /** Set when the phone refuses to save, so it is never silent. */
  saveFailed: boolean;
}

function load(): State {
  const read = (key: string): any => {
    try {
      return JSON.parse(localStorage.getItem(`${PREFIX}:${key}`) ?? 'null');
    } catch {
      return null;
    }
  };
  const list = read('records');
  const recs = (Array.isArray(list) ? list : []).map(normalize).filter((r): r is Rec => r !== null);
  return {
    records: new Map(recs.map((r) => [r.id, r])),
    settings: { me: '', home: null, code: '', ...read('settings') },
    saveFailed: false,
  };
}

let state = load();
const listeners = new Set<() => void>();
const localEdits = new Set<(recs: Rec[]) => void>();

function save(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(`${PREFIX}:${key}`, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function setRecords(records: Map<string, Rec>) {
  if (records === state.records) return;
  state = { ...state, records, saveFailed: !save('records', [...records.values()]) };
  listeners.forEach((l) => l());
}

export const getState = () => state;
export const useStore = () => useSyncExternalStore((l) => (listeners.add(l), () => listeners.delete(l)), getState);

/** Save an edit made on this phone. */
export function put(...recs: Rec[]) {
  const stamped = recs.map((r) => {
    // Always newer than the version being replaced, even if the two phones' clocks disagree.
    const previous = state.records.get(r.id)?.updatedAt ?? 0;
    return { ...r, updatedAt: Math.max(Date.now(), previous + 1) };
  });
  setRecords(merge(state.records, stamped));
  localEdits.forEach((l) => l(stamped));
}

/** Take in records from the other phone. */
export const receive = (recs: Rec[]) => setRecords(merge(state.records, recs));

/** Take in a backup file. Returns how many records were usable, or null if it isn't a backup. */
export function importBackup(text: string): number | null {
  try {
    const list = JSON.parse(text)?.records;
    if (!Array.isArray(list)) return null;
    const recs = list.map(normalize).filter((r): r is Rec => r !== null);
    receive(recs);
    localEdits.forEach((l) => l(recs));
    return recs.length;
  } catch {
    return null;
  }
}

export const exportBackup = () =>
  JSON.stringify({ app: 'food-for-no-thought', version: 1, records: [...state.records.values()] }, null, 2);

export function onLocalEdit(fn: (recs: Rec[]) => void) {
  localEdits.add(fn);
  return () => void localEdits.delete(fn);
}

export function setSettings(patch: Partial<Settings>) {
  const settings = { ...state.settings, ...patch };
  state = { ...state, settings, saveFailed: !save('settings', settings) };
  listeners.forEach((l) => l());
}

export const fresh = () => ({ id: newId(), createdAt: Date.now(), updatedAt: Date.now(), deleted: false });
