import { useEffect } from 'react';
import { Loader2, X, Inbox, AlertTriangle } from 'lucide-react';
import { LEVEL_COLOR } from '../lib/constants';

export function ThreatBadge({ level, pulse = true }) {
  const c = LEVEL_COLOR[level] || '#999';
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${level === 'Critical' && pulse ? 'animate-pulseGlow' : ''}`}
      style={{ color: c, borderColor: c + '66', background: c + '1a' }}
    >
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: c }} />
      {level}
    </span>
  );
}

const STATUS_COLOR = { Active: 'text-red-300 bg-red-500/10', Captured: 'text-emerald-300 bg-emerald-500/10', Missing: 'text-amber-300 bg-amber-500/10', Unknown: 'text-stone-300 bg-stone-500/10' };
export const StatusBadge = ({ status }) => (
  <span className={`rounded-md px-2 py-0.5 text-xs font-medium ${STATUS_COLOR[status] || STATUS_COLOR.Unknown}`}>{status}</span>
);

export const Chip = ({ children }) => (
  <span className="rounded-md border border-ink-600 bg-ink-800 px-2 py-0.5 text-xs text-stone-300">{children}</span>
);

export const Spinner = ({ className = '' }) => <Loader2 className={`animate-spin ${className}`} size={18} />;

export const PageLoader = ({ label = 'Loading intelligence...' }) => (
  <div className="flex flex-col items-center justify-center gap-3 py-24 text-stone-400">
    <Spinner className="text-flame-500" />
    <p className="text-sm">{label}</p>
  </div>
);

export const Skeleton = ({ className = '' }) => <div className={`animate-pulse rounded-lg bg-ink-700/70 ${className}`} />;

export function EmptyState({ title, hint, action }) {
  return (
    <div className="card flex flex-col items-center gap-2 px-6 py-14 text-center">
      <Inbox className="text-flame-500/70" size={36} />
      <h3 className="font-display text-lg text-stone-100">{title}</h3>
      {hint && <p className="max-w-sm text-sm text-stone-400">{hint}</p>}
      {action}
    </div>
  );
}

export function ErrorState({ message, onRetry }) {
  return (
    <div className="card flex flex-col items-center gap-3 border-red-500/30 px-6 py-12 text-center">
      <AlertTriangle className="text-red-400" size={34} />
      <p className="text-sm text-stone-300">{message}</p>
      {onRetry && <button className="btn-ghost" onClick={onRetry}>Try again</button>}
    </div>
  );
}

export function PageHeader({ eyebrow, title, subtitle, actions }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4 animate-fadeUp">
      <div>
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1 className="font-display text-2xl font-bold text-gold-400 sm:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm italic text-stone-400">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

// Centered modal
export function Modal({ open, onClose, title, children, wide = false }) {
  useEscape(open, onClose);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm" onMouseDown={onClose}>
      <div
        className={`card max-h-[90vh] w-full overflow-y-auto p-6 animate-fadeUp ${wide ? 'max-w-2xl' : 'max-w-lg'}`}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between gap-4">
          <h2 className="font-display text-xl text-gold-400">{title}</h2>
          <button onClick={onClose} className="text-stone-400 hover:text-flame-400" aria-label="Close"><X size={20} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

// Right-side slide-over panel (used for create forms)
export function Drawer({ open, onClose, title, children }) {
  useEscape(open, onClose);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm" onMouseDown={onClose}>
      <aside
        className="absolute right-0 top-0 h-full w-full max-w-md overflow-y-auto border-l border-flame-500/30 bg-ink-900 p-6 animate-slideIn"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="mb-5 flex items-start justify-between gap-4">
          <h2 className="font-display text-xl text-gold-400">{title}</h2>
          <button onClick={onClose} className="text-stone-400 hover:text-flame-400" aria-label="Close"><X size={20} /></button>
        </div>
        {children}
      </aside>
    </div>
  );
}

function useEscape(open, onClose) {
  useEffect(() => {
    if (!open) return;
    const h = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [open, onClose]);
}

export function Field({ label, error, hint, children }) {
  return (
    <div>
      <label className="label">{label}</label>
      {children}
      {hint && !error && <p className="mt-1 text-xs text-stone-500">{hint}</p>}
      {error && <p className="mt-1 text-xs text-red-400">{error}</p>}
    </div>
  );
}

export function ConfirmModal({ open, onClose, onConfirm, title, message, busy }) {
  return (
    <Modal open={open} onClose={onClose} title={title}>
      <p className="mb-5 text-sm text-stone-300">{message}</p>
      <div className="flex justify-end gap-2">
        <button className="btn-ghost" onClick={onClose}>Cancel</button>
        <button className="btn bg-red-600 text-white hover:bg-red-500" onClick={onConfirm} disabled={busy}>
          {busy && <Spinner />} Delete
        </button>
      </div>
    </Modal>
  );
}
