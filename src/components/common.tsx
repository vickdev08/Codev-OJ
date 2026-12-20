'use client';
import { useEffect, useState, type ReactNode } from 'react';
import { X, AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';
import { verdictNames } from './types';
export function Badge({ children, tone = 'neutral' }: { children: ReactNode; tone?: string }) {
  return <span className={'pill ' + tone}>{children}</span>;
}
export function VerdictBadge({ verdict }: { verdict: string }) {
  const tone =
    verdict === 'AC'
      ? 'success'
      : ['JUDGING', 'QUEUED'].includes(verdict)
        ? 'info'
        : ['CE', 'RL', 'IE'].includes(verdict)
          ? 'warning'
          : 'danger';
  return (
    <span className={'pill mono ' + tone} title={verdictNames[verdict] || verdict}>
      {verdict === 'AC' && <CheckCircle2 size={12} />} {verdict}
    </span>
  );
}
export function Empty({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty">
      <div className="empty-icon">
        <AlertCircle size={25} />
      </div>
      <strong>{title}</strong>
      {description && <p>{description}</p>}
      {action}
    </div>
  );
}
export function Loading({ label = 'Loading contest…' }: { label?: string }) {
  return (
    <div className="empty">
      <Loader2 size={24} className="spin" />
      <p>{label}</p>
    </div>
  );
}
export function Modal({
  title,
  children,
  onClose,
  wide = false,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  wide?: boolean;
}) {
  useEffect(() => {
    const listener = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, [onClose]);
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={'modal ' + (wide ? 'wide' : '')}
      >
        <div className="modal-head">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={20} />
          </button>
        </div>
        {children}
      </section>
    </div>
  );
}
export function useNow() {
  const [now, setNow] = useState(0);
  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 1000);
    const initial = setTimeout(() => setNow(Date.now()), 0);
    return () => {
      clearInterval(interval);
      clearTimeout(initial);
    };
  }, []);
  return now;
}
export function Countdown({ end }: { end: string }) {
  const now = useNow();
  if (!now) return <span className="mono">—</span>;
  const seconds = Math.max(0, Math.floor((+new Date(end) - now) / 1000));
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    <span className="mono">
      {Math.floor(seconds / 86400)}d {pad(Math.floor(seconds / 3600) % 24)}:
      {pad(Math.floor(seconds / 60) % 60)}:{pad(seconds % 60)}
    </span>
  );
}
export function FormField({
  label,
  children,
  hint,
}: {
  label: string;
  children: ReactNode;
  hint?: string;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  );
}
export function ErrorLine({ error }: { error: string }) {
  return error ? (
    <div className="error-line" role="alert">
      <AlertCircle size={16} />
      {error}
    </div>
  ) : null;
}
