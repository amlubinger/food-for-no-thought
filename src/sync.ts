import { useSyncExternalStore } from 'react';
import { FIREBASE } from './config';
import { normalize } from './records';
import { DEMO, getState, onLocalEdit, receive } from './store';
import type { Rec } from './types';

const EMULATOR = import.meta.env.VITE_FIREBASE_EMULATOR === '1';
const config = EMULATOR ? { ...FIREBASE, apiKey: 'demo', projectId: 'demo-food-for-no-thought' } : FIREBASE;
export const SYNC_READY = !DEMO && Boolean(config.apiKey && config.projectId);

export type SyncStatus = 'off' | 'connecting' | 'on' | 'offline' | 'error';
let status: SyncStatus = 'off';
let empty = false;
const listeners = new Set<() => void>();
function set(s: SyncStatus) {
  status = s;
  listeners.forEach((l) => l());
}
export const useSync = () => useSyncExternalStore((l) => (listeners.add(l), () => listeners.delete(l)), () => status);
/** True when the shared list had nothing in it on connecting, a hint that the code may be mistyped. */
export const sharedListWasEmpty = () => empty;

async function connect() {
  const [{ initializeApp, getApps }, auth, fs] = await Promise.all([
    import('firebase/app'), import('firebase/auth'), import('firebase/firestore'),
  ]);
  const existing = getApps()[0];
  const app = existing ?? initializeApp(config);
  const a = auth.getAuth(app);
  const db = fs.getFirestore(app);
  if (!existing && EMULATOR) {
    auth.connectAuthEmulator(a, 'http://127.0.0.1:9099', { disableWarnings: true });
    fs.connectFirestoreEmulator(db, '127.0.0.1', 8080);
  }
  await a.authStateReady();
  // Anonymous: no accounts or passwords. The sharing code is what grants access.
  if (!a.currentUser) await auth.signInAnonymously(a);
  return { db, fs };
}

/** Keeps this phone and the shared list in step until the returned function is called. */
export function startSync(code: string): () => void {
  let stopped = false;
  let retry: ReturnType<typeof setTimeout> | undefined;
  const cleanup: (() => void)[] = [];
  const reset = () => cleanup.splice(0).forEach((f) => f());

  const fail = (e: unknown) => {
    if (stopped) return;
    console.error('Sync failed', e);
    reset();
    set(navigator.onLine ? 'error' : 'offline');
    retry = setTimeout(run, 15000);
  };

  async function run() {
    clearTimeout(retry);
    reset();
    if (status !== 'error') set('connecting');
    try {
      const { db, fs } = await connect();
      if (stopped) return;
      const col = fs.collection(db, 'lists', code, 'records');
      const push = (recs: Rec[]) => {
        for (const r of recs) fs.setDoc(fs.doc(col, r.id), r).catch(fail);
      };
      let caughtUp = false;
      cleanup.push(
        onLocalEdit((recs) => { if (caughtUp) push(recs); }),
        fs.onSnapshot(col, { includeMetadataChanges: true }, (snap) => {
          const remote = new Map<string, number>();
          const incoming: Rec[] = [];
          const changed = caughtUp ? snap.docChanges().map((c) => c.doc) : snap.docs;
          for (const d of changed) {
            if (d.metadata.hasPendingWrites) continue;
            const r = normalize({ ...d.data(), id: d.id });
            if (r) {
              incoming.push(r);
              remote.set(r.id, r.updatedAt);
            }
          }
          receive(incoming);
          if (!snap.metadata.fromCache && !caughtUp) {
            // First answer from the server: send whatever it is missing, including edits made offline.
            caughtUp = true;
            empty = snap.empty;
            push([...getState().records.values()].filter((r) => r.updatedAt > (remote.get(r.id) ?? 0)));
          }
          set(snap.metadata.fromCache ? (navigator.onLine ? 'connecting' : 'offline') : 'on');
        }, fail),
      );
    } catch (e) {
      fail(e);
    }
  }

  const online = () => void run();
  addEventListener('online', online);
  void run();
  return () => {
    stopped = true;
    clearTimeout(retry);
    removeEventListener('online', online);
    reset();
    set('off');
  };
}
