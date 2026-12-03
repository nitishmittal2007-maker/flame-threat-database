import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Search, MapPin, Calendar, Link2, Trash2, Unlink, Users } from 'lucide-react';
import toast from 'react-hot-toast';
import { IncidentAPI, VillainAPI, errMsg } from '../services/api';
import { useAuth } from '../context/AuthContext';
import useDebounce from '../hooks/useDebounce';
import { fmtDate, fmtDateTime, toISO } from '../lib/constants';
import { ConfirmModal, Drawer, EmptyState, ErrorState, Field, Modal, PageHeader, PageLoader, Skeleton, Spinner, ThreatBadge } from '../components/ui';

export default function Incidents() {
  const { isAdmin } = useAuth();
  const [q, setQ] = useState('');
  const dq = useDebounce(q);
  const [list, setList] = useState(null);
  const [error, setError] = useState('');
  const [creating, setCreating] = useState(false);
  const [openId, setOpenId] = useState(null);
  const closeDetail = useCallback(() => setOpenId(null), []);

  const load = useCallback(() => {
    setError('');
    IncidentAPI.list(dq ? { q: dq } : {}).then(setList).catch((e) => setError(errMsg(e)));
  }, [dq]);
  useEffect(load, [load]);

  return (
    <>
      <PageHeader eyebrow="Field events" title="Incidents" subtitle="Link every incident to the villains involved"
        actions={<button className="btn-primary" onClick={() => setCreating(true)}><Plus size={16} /> New incident</button>} />

      <div className="relative mb-6 animate-fadeUp">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-500" />
        <input className="input !pl-9" placeholder="Search title, description or location..." value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      {error ? <ErrorState message={error} onRetry={load} /> : !list ? (
        <div className="grid gap-4 md:grid-cols-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-32" />)}</div>
      ) : list.length === 0 ? (
        <EmptyState title={q ? 'No incidents match' : 'No incidents logged yet'} hint={q ? 'Try different keywords.' : 'Log the first incident and link the villains behind it.'}
          action={!q && <button className="btn-primary mt-2" onClick={() => setCreating(true)}><Plus size={16} /> New incident</button>} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {list.map((i, idx) => (
            <button key={i.id} onClick={() => setOpenId(i.id)} style={{ animationDelay: `${Math.min(idx, 10) * 40}ms` }}
              className="card card-hover p-5 text-left animate-fadeUp">
              <div className="mb-2 flex items-start justify-between gap-3">
                <h3 className="font-display text-lg font-bold text-stone-100">{i.title}</h3>
                <span className="flex shrink-0 items-center gap-1 rounded-md bg-flame-500/10 px-2 py-0.5 text-xs text-flame-300"><Link2 size={11} />{i.villain_count}</span>
              </div>
              {i.description && <p className="mb-3 line-clamp-2 text-sm text-stone-400">{i.description}</p>}
              <div className="flex flex-wrap gap-4 text-xs text-stone-500">
                <span className="flex items-center gap-1"><MapPin size={12} className="text-flame-500" />{i.location || 'Unknown'}</span>
                <span className="flex items-center gap-1"><Calendar size={12} className="text-flame-500" />{fmtDate(i.occurred_at)}</span>
              </div>
            </button>
          ))}
        </div>
      )}

      <Drawer open={creating} onClose={() => setCreating(false)} title="New incident">
        <IncidentForm onCancel={() => setCreating(false)} onDone={() => { setCreating(false); load(); }} />
      </Drawer>
      <IncidentDetail id={openId} isAdmin={isAdmin} onClose={closeDetail} onChanged={load} />
    </>
  );
}

function IncidentForm({ onDone, onCancel }) {
  const [f, setF] = useState({ title: '', description: '', location: '', occurred_at: '' });
  const [villains, setVillains] = useState(null);
  const [picked, setPicked] = useState([]);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { VillainAPI.list().then(setVillains).catch((e) => toast.error(errMsg(e))); }, []);
  const set = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.value }));
  const toggle = (id) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  const submit = async (e) => {
    e.preventDefault();
    if (!f.title.trim()) return setErr('Title is required');
    setBusy(true);
    try {
      await IncidentAPI.create({ title: f.title.trim(), description: f.description.trim(), location: f.location.trim(), occurred_at: toISO(f.occurred_at), villain_ids: picked });
      toast.success('Incident logged'); onDone();
    } catch (e2) { toast.error(errMsg(e2)); } finally { setBusy(false); }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label="Title *" error={err}><input className="input" value={f.title} onChange={set('title')} placeholder="e.g. Substation Explosion" autoFocus /></Field>
      <Field label="Description"><textarea className="input min-h-[80px]" value={f.description} onChange={set('description')} /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Location"><input className="input" value={f.location} onChange={set('location')} placeholder="Manhattan" /></Field>
        <Field label="When" hint="Empty = now"><input type="datetime-local" className="input" value={f.occurred_at} onChange={set('occurred_at')} /></Field>
      </div>
      <div>
        <p className="label">Villains involved ({picked.length})</p>
        {!villains ? <p className="text-sm text-stone-500">Loading...</p> : villains.length === 0 ? <p className="text-sm text-stone-500">No villains on file yet.</p> : (
          <div className="max-h-56 space-y-1 overflow-y-auto rounded-lg border border-ink-600 bg-ink-800 p-2">
            {villains.map((v) => (
              <label key={v.id} className={`flex cursor-pointer items-center justify-between gap-2 rounded-md px-2 py-1.5 text-sm transition ${picked.includes(v.id) ? 'bg-flame-500/15' : 'hover:bg-ink-700'}`}>
                <span className="flex items-center gap-2"><input type="checkbox" className="accent-orange-500" checked={picked.includes(v.id)} onChange={() => toggle(v.id)} />{v.name}</span>
                <ThreatBadge level={v.threat_level} pulse={false} />
              </label>))}
          </div>)}
      </div>
      <div className="flex justify-end gap-2"><button type="button" className="btn-ghost" onClick={onCancel}>Cancel</button><button className="btn-primary" disabled={busy}>{busy && <Spinner />}Log incident</button></div>
    </form>
  );
}

function IncidentDetail({ id, isAdmin, onClose, onChanged }) {
  const [inc, setInc] = useState(null);
  const [all, setAll] = useState([]);
  const [sel, setSel] = useState('');
  const [confirm, setConfirm] = useState(false);

  const load = useCallback(() => { IncidentAPI.get(id).then(setInc).catch((e) => { toast.error(errMsg(e)); onClose(); }); }, [id, onClose]);
  useEffect(() => {
    if (!id) return;
    setInc(null); setSel(''); load();
    VillainAPI.list().then(setAll).catch(() => {});
  }, [id, load]);

  if (!id) return null;
  const linkedIds = new Set((inc?.villains || []).map((v) => v.id));
  const options = all.filter((v) => !linkedIds.has(v.id));

  const link = async () => {
    if (!sel) return;
    try { await IncidentAPI.link(id, sel); toast.success('Villain linked'); setSel(''); load(); onChanged(); } catch (e) { toast.error(errMsg(e)); }
  };
  const unlink = async (vid) => {
    try { await IncidentAPI.unlink(id, vid); toast.success('Unlinked'); load(); onChanged(); } catch (e) { toast.error(errMsg(e)); }
  };
  const remove = async () => {
    try { await IncidentAPI.remove(id); toast.success('Incident deleted'); setConfirm(false); onClose(); onChanged(); } catch (e) { toast.error(errMsg(e)); }
  };

  return (
    <>
      <Modal open onClose={onClose} title={inc?.title || 'Incident'} wide>
        {!inc ? <PageLoader label="Loading incident..." /> : (
          <div className="space-y-5">
            {inc.description && <p className="text-sm text-stone-300">{inc.description}</p>}
            <div className="flex flex-wrap gap-4 text-xs text-stone-400">
              <span className="flex items-center gap-1"><MapPin size={13} className="text-flame-500" />{inc.location || 'Unknown'}</span>
              <span className="flex items-center gap-1"><Calendar size={13} className="text-flame-500" />{fmtDateTime(inc.occurred_at)}</span>
            </div>
            <div>
              <p className="label"><Users size={11} className="mr-1 inline" />Villains involved ({inc.villains.length})</p>
              {inc.villains.length === 0 ? <p className="text-sm text-stone-500">No villains linked yet.</p> : (
                <ul className="space-y-2">{inc.villains.map((v) => (
                  <li key={v.id} className="flex items-center justify-between gap-3 rounded-lg border border-ink-600 bg-ink-800 px-3 py-2">
                    <Link to={`/villains/${v.id}`} className="font-medium text-stone-100 hover:text-flame-300">{v.name}</Link>
                    <span className="flex items-center gap-2"><ThreatBadge level={v.threat_level} pulse={false} />
                      <button className="text-stone-500 hover:text-red-400" onClick={() => unlink(v.id)} aria-label={`Unlink ${v.name}`}><Unlink size={15} /></button></span>
                  </li>))}</ul>)}
            </div>
            {options.length > 0 && (
              <div className="flex gap-2">
                <select className="input" value={sel} onChange={(e) => setSel(e.target.value)}>
                  <option value="">Link another villain...</option>{options.map((v) => <option key={v.id} value={v.id}>{v.name} ({v.threat_level})</option>)}</select>
                <button className="btn-primary shrink-0" onClick={link} disabled={!sel}><Link2 size={15} /> Link</button>
              </div>)}
            {isAdmin && <div className="border-t border-ink-700 pt-4"><button className="btn-danger" onClick={() => setConfirm(true)}><Trash2 size={15} /> Delete incident</button></div>}
          </div>)}
      </Modal>
      <ConfirmModal open={confirm} onClose={() => setConfirm(false)} onConfirm={remove} title="Delete incident?" message="This removes the incident and its villain links." />
    </>
  );
}
