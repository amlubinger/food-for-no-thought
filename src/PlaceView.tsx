import { useState } from 'react';
import { directionsUrl } from './maps';
import type { Entry } from './records';
import { put } from './store';
import type { Review } from './types';
import { Stars } from './ui';

const AGAIN = { yes: 'Would go back', maybe: 'Might go back', no: "Wouldn't go back" };
export const showDate = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
};

export function PlaceView({ entry, onEdit, onReview, onDeleted }: {
  entry: Entry;
  onEdit: () => void;
  onReview: (r?: Review) => void;
  onDeleted: () => void;
}) {
  const { place: p, reviews, rating, been } = entry;
  const [confirming, setConfirming] = useState(false);
  return (
    <>
      <p className="address">{p.address || 'No address saved'}</p>
      <p className="summary">
        {rating !== null ? <Stars value={rating} /> : <span className="tag">{been ? 'Been, not rated' : 'Want to try'}</span>}
        {p.price > 0 && <span>{'$'.repeat(p.price)}</span>}
      </p>
      <div className="actions">
        <a className="primary" href={directionsUrl(p)} target="_blank" rel="noreferrer">Directions</a>
        {p.phone && <a className="secondary" href={`tel:${p.phone.replace(/[^+\d]/g, '')}`}>Call</a>}
        {p.url && <a className="secondary" href={p.url} target="_blank" rel="noreferrer">Website</a>}
      </div>
      {p.note && <p className="note">{p.note}</p>}
      <dl className="facts">
        <dt>Type</dt><dd>{p.type}</dd>
        <dt>Cuisine</dt><dd>{p.cuisines.join(', ') || 'Not set'}</dd>
        <dt>Good for</dt><dd>{p.meals.join(', ') || 'Not set'}</dd>
        <dt>How</dt><dd>{p.service.join(', ') || 'Not set'}</dd>
        <dt>Wear</dt><dd>{p.attire.join(', ') || 'Not set'}</dd>
      </dl>
      <h3>Reviews</h3>
      {reviews.length === 0 && <p className="hint">{been ? 'Nobody has reviewed it yet.' : 'Add one after you go.'}</p>}
      <ul className="reviews">
        {reviews.map((r) => (
          <li key={r.id}>
            <div><b>{r.by}</b> <Stars value={r.rating} /></div>
            <p className="hint">{showDate(r.date)}, {AGAIN[r.again].toLowerCase()}</p>
            {r.note && <p>{r.note}</p>}
            <button type="button" className="plain" onClick={() => onReview(r)}>Edit</button>
            <button type="button" className="plain" onClick={() => put({ ...r, deleted: true })}>Delete</button>
          </li>
        ))}
      </ul>
      <button type="button" className="primary wide" onClick={() => onReview()}>Add a review</button>
      <div className="actions quiet">
        <button type="button" className="secondary" onClick={onEdit}>Edit place</button>
        {confirming ? (
          <>
            <button type="button" className="danger" onClick={() => { put({ ...p, deleted: true }); onDeleted(); }}>Yes, delete it</button>
            <button type="button" className="secondary" onClick={() => setConfirming(false)}>Keep it</button>
          </>
        ) : <button type="button" className="secondary" onClick={() => setConfirming(true)}>Delete place</button>}
      </div>
    </>
  );
}
