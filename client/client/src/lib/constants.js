export const LEVELS = ['Low', 'Medium', 'High', 'Critical'];
export const STATUSES = ['Active', 'Captured', 'Missing', 'Unknown'];
export const LEVEL_COLOR = { Low: '#4ade80', Medium: '#facc15', High: '#fb923c', Critical: '#ef4444' };
export const fmtDate = (d) =>
  d ? new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '-';
export const fmtDateTime = (d) =>
  d ? new Date(d).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '-';
// <input type="datetime-local"> value -> ISO (or undefined when empty)
export const toISO = (v) => (v ? new Date(v).toISOString() : undefined);
