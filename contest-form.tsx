'use client';
import { useState } from 'react';
import { api, type ContestView } from './types';
import { ErrorLine, FormField, Modal } from './common';
const local = (d: Date) => new Date(+d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
export function ContestForm({
  contest,
  onClose,
  onSave,
}: {
  contest?: ContestView;
  onClose: () => void;
  onSave: (id: string) => void;
}) {
  const [name, setName] = useState(contest?.name || '');
  const [start, setStart] = useState(() =>
    local(contest ? new Date(contest.startsAt) : new Date()),
  );
  const [end, setEnd] = useState(() =>
    local(contest ? new Date(contest.endsAt) : new Date(Date.now() + 7 * 86400000)),
  );
  const [penalty, setPenalty] = useState(contest?.penalty ?? 20);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return (
    <Modal title={contest ? 'Edit contest' : 'New contest'} onClose={onClose}>
      <form
        className="form-body"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError('');
          try {
            const r = await api<{ id: string }>('/api/contest', {
              id: contest?.id,
              name,
              startsAt: new Date(start).toISOString(),
              endsAt: new Date(end).toISOString(),
              penalty,
            });
            onSave(r.id);
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <FormField label="Contest name">
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="D4457-LB09-PRACTICE-JKT"
          />
        </FormField>
        <div className="form-grid">
          <FormField label="Start (local time)">
            <input
              type="datetime-local"
              required
              value={start}
              onChange={(e) => setStart(e.target.value)}
            />
          </FormField>
          <FormField label="End (local time)">
            <input
              type="datetime-local"
              required
              value={end}
              onChange={(e) => setEnd(e.target.value)}
            />
          </FormField>
        </div>
        <FormField label="ICPC penalty (minutes)">
          <input
            type="number"
            min={0}
            max={180}
            value={penalty}
            onChange={(e) => setPenalty(+e.target.value)}
          />
        </FormField>
        <ErrorLine error={error} />
        <div className="actions end">
          <button type="button" className="secondary" onClick={onClose}>
            Cancel
          </button>
          <button className="primary" disabled={busy}>
            {busy ? 'Saving…' : 'Save contest'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
