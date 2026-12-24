import { useState } from 'react';
import { MAPS_READY } from './maps';
import { cleanCode, isoDate, newShareCode, prettyCode, validCode } from './records';
import { DEMO, exportBackup, importBackup, setSettings, useStore } from './store';
import { sharedListWasEmpty, SYNC_READY, useSync } from './sync';
import { PlaceSearch } from './ui';

const STATUS = {
  off: '', connecting: 'Connecting…', on: 'Up to date on both phones.', offline: "You're offline. Changes will sync when you're back.",
  error: "Sync isn't working right now. Your changes are saved on this phone and it will keep trying.",
};

export function SettingsTab() {
  const { settings: s } = useStore();
  const sync = useSync();
  const [joining, setJoining] = useState('');
  const [message, setMessage] = useState('');
  const [backup, setBackup] = useState('');

  const share = async () => {
    const text = prettyCode(s.code);
    try {
      if (navigator.share) await navigator.share({ text });
      else {
        await navigator.clipboard.writeText(text);
        setMessage('Code copied.');
      }
    } catch { /* closed the share sheet */ }
  };
  const join = () => {
    const code = cleanCode(joining);
    if (!validCode(code)) return setMessage("That code doesn't look right. It should be 24 letters and numbers.");
    setSettings({ code });
    setJoining('');
    setMessage('');
  };
  const save = async () => {
    const file = new File([exportBackup()], `food-for-no-thought-${isoDate(new Date())}.json`, { type: 'application/json' });
    if (navigator.canShare?.({ files: [file] })) return void navigator.share({ files: [file] }).catch(() => {});
    const a = document.createElement('a');
    a.href = URL.createObjectURL(file);
    a.download = file.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  };

  return (
    <>
      <h1>Settings</h1>
      <div className="field">
        <label htmlFor="me">Your name</label>
        <input id="me" value={s.me} placeholder="Shown on your reviews" autoComplete="given-name" onChange={(e) => setSettings({ me: e.target.value })} />
      </div>

      <h3>Home address</h3>
      {s.home
        ? <p className="notice">{s.home.address || s.home.name} <button type="button" className="plain" onClick={() => setSettings({ home: null })}>Change</button></p>
        : <PlaceSearch label="Find your address" placeholder="Street and city" addresses onFound={({ name, address, lat, lng }) => setSettings({ home: { name, address, lat, lng } })} />}
      <p className="hint">Used for travel times. It stays on this phone.</p>

      <h3>Share the list</h3>
      {DEMO ? <p className="hint">Sharing is off in the demo.</p>
        : !SYNC_READY ? <p className="hint">Sync isn't set up yet, so everything is saved on this phone only.</p>
        : s.code ? (
          <>
            <p>{STATUS[sync]}</p>
            {sync === 'on' && sharedListWasEmpty() && <p className="hint">This shared list was empty when you connected. If you were joining your partner's, check the code matches.</p>}
            <p className="code">{prettyCode(s.code)}</p>
            <p className="hint">Enter this code on the other phone. Anyone with it can see and change the list, so only send it to each other.</p>
            <div className="actions">
              <button type="button" className="primary" onClick={share}>Send code</button>
              <button type="button" className="secondary" onClick={() => setSettings({ code: '' })}>Stop syncing</button>
            </div>
          </>
        ) : (
          <>
            <button type="button" className="primary wide" onClick={() => setSettings({ code: newShareCode() })}>Start a shared list</button>
            <div className="field">
              <label htmlFor="join">Or join with a code</label>
              <div className="inline">
                <input id="join" value={joining} autoCapitalize="none" autoCorrect="off" autoComplete="off" onChange={(e) => setJoining(e.target.value)} />
                <button type="button" className="secondary" disabled={!joining.trim()} onClick={join}>Join</button>
              </div>
            </div>
            <p className="hint">Places already on this phone are added to the shared list.</p>
          </>
        )}
      <p role="status">{message}</p>

      <h3>Backup</h3>
      <div className="actions">
        <button type="button" className="secondary" onClick={save}>Save a backup</button>
        <label className="secondary filebutton">Restore a backup
          <input type="file" accept="application/json,.json" onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (!file) return;
            const n = importBackup(await file.text());
            setBackup(n === null ? "That file isn't a Food for No Thought backup." : 'Backup restored. Newer edits on this phone were kept.');
          }} />
        </label>
      </div>
      <p role="status">{backup}</p>
      {!MAPS_READY && <p className="notice">Map search needs an Apple Maps token. The steps are in the project README.</p>}
    </>
  );
}
