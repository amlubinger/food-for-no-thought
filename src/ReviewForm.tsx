import { useState } from 'react';
import { isoDate } from './records';
import { fresh, put, setSettings, useStore } from './store';
import type { Place, Review } from './types';
import { Segments, StarPicker } from './ui';

export type Draft = Pick<Review, 'by' | 'date' | 'rating' | 'again' | 'note'>;
export const blankReview = (by: string): Draft => ({ by, date: isoDate(new Date()), rating: 0, again: 'yes', note: '' });

export function ReviewFields({ draft, onChange, optional, missingName }: {
  draft: Draft;
  onChange: (d: Draft) => void;
  optional?: boolean;
  missingName?: boolean;
}) {
  const set = (patch: Partial<Draft>) => onChange({ ...draft, ...patch });
  return (
    <div className="review-fields">
      <div className="field">
        <span className="label">Your rating{optional && ' (or add it later)'}</span>
        <StarPicker value={draft.rating} onChange={(rating) => set({ rating })} />
      </div>
      {(!optional || draft.rating > 0) && (
        <>
          <div className="pair">
            <div className="field">
              <label htmlFor="by">Reviewed by{missingName && <span className="missing">needed</span>}</label>
              <input id="by" value={draft.by} placeholder="Your name" autoComplete="given-name" onChange={(e) => set({ by: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="date">When you went</label>
              <input id="date" type="date" value={draft.date} max={isoDate(new Date())} onChange={(e) => set({ date: e.target.value || isoDate(new Date()) })} />
            </div>
          </div>
          <div className="field">
            <span className="label">Would you go back?</span>
            <Segments label="Would you go back?" value={draft.again} onChange={(again) => set({ again })}
              options={[['yes', 'Yes'], ['maybe', 'Maybe'], ['no', 'No']]} />
          </div>
          <div className="field">
            <label htmlFor="rnote">Review notes</label>
            <textarea id="rnote" rows={3} value={draft.note} placeholder="What you had, what to get next time" onChange={(e) => set({ note: e.target.value })} />
          </div>
        </>
      )}
    </div>
  );
}

export function ReviewForm({ place, existing, onDone }: { place: Place; existing?: Review; onDone: () => void }) {
  const { settings } = useStore();
  const [draft, setDraft] = useState<Draft>(existing ?? blankReview(settings.me));
  const [tried, setTried] = useState(false);
  const save = () => {
    setTried(true);
    const by = draft.by.trim();
    if (!draft.rating || !by) return;
    const { date, rating, again, note } = draft;
    put({ ...(existing ?? { ...fresh(), kind: 'review' as const, placeId: place.id }), by, date, rating, again, note });
    if (!settings.me) setSettings({ me: by });
    onDone();
  };
  return (
    <form onSubmit={(e) => { e.preventDefault(); save(); }}>
      <ReviewFields draft={draft} onChange={setDraft} missingName={tried && !draft.by.trim()} />
      <div className="savebar">
        {tried && !draft.rating && <p className="problem" role="alert">Tap a star to rate it first.</p>}
        <button className="primary">Save review</button>
      </div>
    </form>
  );
}
