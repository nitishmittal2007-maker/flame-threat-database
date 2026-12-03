import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Pencil, Trash2, MapPin, Zap, Users, Plus, Eye, Siren, History, Link2, Unlink, ShieldAlert } from 'lucide-react';
import toast from 'react-hot-toast';
import { VillainAPI, IncidentAPI, ReportAPI, errMsg } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { LEVELS, LEVEL_COLOR, fmtDate, fmtDateTime, toISO } from '../lib/constants';
import VillainForm from '../components/VillainForm';
import VillainImage from '../components/VillainImage';
import LocationPicker from '../components/LocationPicker';
import { ConfirmModal, EmptyState, ErrorState, Field, Modal, PageLoader, Spinner, StatusBadge, ThreatBadge } from '../components/ui';

export default function VillainDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const { isAdmin } = useAuth();
  const [v, setV] = useState(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('reports');
  const [modal, setModal] = useState(null); // edit | threat | report | link | delete | delReport
  const [target, setTarget] = useState(null);

  const load = useCallback(() => {
    setError('');
    VillainAPI.get(id).then(setV).catch((e) => setError(errMsg(e)));
  }, [id]);
  useEffect(() => { setV(null); load(); }, [load]);

  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!v) return <PageLoader label="Opening case file..." />;

  const close = () => { setModal(null); setTarget(null); };
  const color = LEVEL_COLOR[v.threat_level];

  const tabs = [
    { key: 'reports', label: 'Intel reports', icon: Eye, n: v.reports.length },
    { key: 'incidents', label: 'Incidents', icon: Siren, n: v.incidents.length },
    { key: 'history', label: 'Threat history', icon: History, n: v.threat_history.length },
  ];

  const removeVillain = async () => {
    try { await VillainAPI.remove(v.id); toast.success('Profile deleted'); nav('/villains'); }
    catch (e) { toast.error(errMsg(e)); }
  };

  return (
    <>
      <Link to="/villains" className="mb-4 inline-flex items-center gap-1 text-sm text-stone-400 hover:text-flame-400"><ArrowLeft size={15} /> All villains</Link>

      <section className="card mb-6 overflow-hidden animate-fadeUp" style={{ borderTop: `3px solid ${color}` }}>
        <div className="flex flex-wrap items-start justify-between gap-4 p-6">
          <div className="flex min-w-0 flex-1 flex-col gap-5 sm:flex-row">
            <VillainImage villain={v} className="w-40 sm:w-44" />
            <div className="min-w-0">
            <p className="eyebrow">Case file #{String(v.id).padStart(4, '0')}</p>
            <h1 className="font-display text-3xl font-bold text-stone-100">{v.name}</h1>
            {v.aliases.length > 0 && <p className="mt-1 text-sm italic text-stone-400">aka {v.aliases.join(' · ')}</p>}
            <div className="mt-3 flex flex-wrap items-center gap-2"><ThreatBadge level={v.threat_level} /><StatusBadge status={v.status} />
              <span className="flex items-center gap-1 text-sm text-stone-400"><MapPin size={14} className="text-flame-500" />{v.last_known_location || 'Location unknown'}</span></div>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button className="btn-ghost" onClick={() => setModal('threat')}><ShieldAlert size={15} /> Reclassify</button>
            <button className="btn-ghost" onClick={() => setModal('edit')}><Pencil size={15} /> Edit</button>
            {isAdmin && <button className="btn-danger" onClick={() => setModal('delete')}><Trash2 size={15} /> Delete</button>}
          </div>
        </div>
        <div className="grid gap-px border-t border-ink-700 bg-ink-700 md:grid-cols-3">
          <div className="bg-ink-900 p-5"><p className="label"><Zap size={11} className="mr-1 inline" />Abilities</p>
            {v.abilities.length ? <div className="flex flex-wrap gap-1.5">{v.abilities.map((a) => <span key={a} className="rounded-md bg-flame-500/10 px-2 py-0.5 text-xs text-flame-300">{a}</span>)}</div> : <p className="text-sm text-stone-500">None recorded</p>}</div>
          <div className="bg-ink-900 p-5"><p className="label"><Users size={11} className="mr-1 inline" />Affiliations</p>
            {v.affiliations.length ? <div className="flex flex-wrap gap-1.5">{v.affiliations.map((a) => <span key={a} className="rounded-md bg-ink-700 px-2 py-0.5 text-xs text-stone-300">{a}</span>)}</div> : <p className="text-sm text-stone-500">None recorded</p>}</div>
          <div className="bg-ink-900 p-5"><p className="label">Classification reason</p><p className="text-sm text-stone-300">{v.threat_reason || '-'}</p></div>
        </div>
      </section>

      {/* Tabs */}
      <div className="mb-4 flex flex-wrap items-center gap-2 border-b border-ink-700">
        {tabs.map(({ key, label, icon: Icon, n }) => (
          <button key={key} onClick={() => setTab(key)}
            className={`-mb-px flex items-center gap-2 border-b-2 px-3 py-2.5 text-sm font-medium transition ${tab === key ? 'border-flame-500 text-flame-300' : 'border-transparent text-stone-400 hover:text-stone-200'}`}>
            <Icon size={15} />{label}<span className="rounded-full bg-ink-700 px-1.5 text-xs">{n}</span>
          </button>
        ))}
        <div className="ml-auto pb-1.5">
          {tab === 'reports' && <button className="btn-primary !py-1.5" onClick={() => setModal('report')}><Plus size={15} /> Add report</button>}
          {tab === 'incidents' && <button className="btn-primary !py-1.5" onClick={() => setModal('link')}><Link2 size={15} /> Link incident</button>}
        </div>
      </div>

      <div className="animate-fadeUp">
        {tab === 'reports' && (v.reports.length === 0
          ? <EmptyState title="No intelligence reports yet" hint="Log a sighting or an eyewitness account against this profile." action={<button className="btn-primary mt-2" onClick={() => setModal('report')}><Plus size={15} /> Add report</button>} />
          : <ul className="space-y-3">{v.reports.map((r) => (
            <li key={r.id} className="card p-4">
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                <span className={`rounded-md px-2 py-0.5 text-xs font-semibold ${r.type === 'Sighting' ? 'bg-sky-500/15 text-sky-300' : 'bg-violet-500/15 text-violet-300'}`}>{r.type}</span>
                <span className="text-xs text-stone-500">{fmtDateTime(r.reported_at)}</span>
              </div>
              <p className="text-sm text-stone-200">{r.description}</p>
              <div className="mt-2 flex items-center justify-between text-xs text-stone-500">
                <span className="flex flex-wrap items-center gap-1.5">
                  {r.location && <><MapPin size={11} className="inline text-flame-500" />{r.location} · </>}
                  {r.latitude != null && r.longitude != null && (
                    <span className="font-mono text-stone-400">({Number(r.latitude).toFixed(3)}, {Number(r.longitude).toFixed(3)}) · </span>
                  )}
                  by {r.created_by_name || 'unknown'}
                </span>
                <span className="flex items-center gap-2">
                  <button type="button" className="text-flame-400 hover:text-flame-300" onClick={() => { setTarget(r); setModal('editReportLoc'); }}>
                    {r.latitude != null ? 'Edit map' : 'Add map pin'}
                  </button>
                  {isAdmin && <button className="text-red-400 hover:text-red-300" onClick={() => { setTarget(r); setModal('delReport'); }} aria-label="Delete report"><Trash2 size={14} /></button>}
                </span>
              </div>
            </li>))}</ul>)}

        {tab === 'incidents' && (v.incidents.length === 0
          ? <EmptyState title="Not linked to any incident" hint="Link this villain to an incident to expose connections." action={<button className="btn-primary mt-2" onClick={() => setModal('link')}><Link2 size={15} /> Link incident</button>} />
          : <ul className="space-y-3">{v.incidents.map((i) => (
            <li key={i.id} className="card flex items-start justify-between gap-3 p-4">
              <div className="min-w-0"><p className="font-semibold text-stone-100">{i.title}</p>
                {i.description && <p className="mt-0.5 text-sm text-stone-400">{i.description}</p>}
                <p className="mt-1 text-xs text-stone-500">{i.location || 'Unknown location'} · {fmtDate(i.occurred_at)}</p></div>
              <button className="btn-ghost !px-2.5 !py-1.5 text-xs" title="Unlink" onClick={async () => {
                try { await IncidentAPI.unlink(i.id, v.id); toast.success('Unlinked'); load(); } catch (e) { toast.error(errMsg(e)); }
              }}><Unlink size={14} /></button>
            </li>))}</ul>)}

        {tab === 'history' && (
          <ol className="relative ml-3 space-y-5 border-l border-flame-500/30 pl-6">
            {v.threat_history.map((h) => (
              <li key={h.id} className="relative">
                <span className="absolute -left-[31px] top-1.5 h-3 w-3 rounded-full ring-4 ring-ink-950" style={{ background: LEVEL_COLOR[h.level] }} />
                <div className="card p-4">
                  <div className="mb-1 flex flex-wrap items-center justify-between gap-2"><ThreatBadge level={h.level} pulse={false} /><span className="text-xs text-stone-500">{fmtDateTime(h.changed_at)}</span></div>
                  <p className="text-sm text-stone-200">{h.reason}</p>
                  <p className="mt-1 text-xs text-stone-500">Classified by {h.changed_by_name || 'unknown'}</p>
                </div>
              </li>))}
          </ol>)}
      </div>

      {/* Modals */}
      <Modal open={modal === 'edit'} onClose={close} title="Edit profile">
        <VillainForm mode="edit" initial={v} onCancel={close} onSubmit={async (body, img = {}) => {
          try { await VillainAPI.update(v.id, body, img); toast.success('Profile updated'); close(); load(); } catch (e) { toast.error(errMsg(e)); }
        }} />
      </Modal>
      <ThreatModal open={modal === 'threat'} onClose={close} villain={v} onDone={() => { close(); load(); }} />
      <ReportModal open={modal === 'report'} onClose={close} villainId={v.id} defaultLoc={v.last_known_location} onDone={() => { close(); load(); }} />
      <ReportLocationModal open={modal === 'editReportLoc'} onClose={close} report={target} onDone={() => { close(); load(); }} />
      <LinkModal open={modal === 'link'} onClose={close} villain={v} onDone={() => { close(); load(); }} />
      <ConfirmModal open={modal === 'delete'} onClose={close} onConfirm={removeVillain} title="Delete profile?" message={`This permanently removes ${v.name}, along with all reports and threat history.`} />
      <ConfirmModal open={modal === 'delReport'} onClose={close} title="Delete report?" message="This report will be permanently removed." onConfirm={async () => {
        try { await ReportAPI.remove(target.id); toast.success('Report deleted'); close(); load(); } catch (e) { toast.error(errMsg(e)); }
      }} />
    </>
  );
}

function ThreatModal({ open, onClose, villain, onDone }) {
  const [level, setLevel] = useState(villain.threat_level);
  const [reason, setReason] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) { setLevel(villain.threat_level); setReason(''); setErr(''); } }, [open, villain.threat_level]);

  const submit = async (e) => {
    e.preventDefault();
    if (!reason.trim()) return setErr('A reason is required for every classification');
    setBusy(true);
    try { await VillainAPI.setThreat(villain.id, level, reason.trim()); toast.success(`Reclassified as ${level}`); onDone(); }
    catch (e2) { toast.error(errMsg(e2)); } finally { setBusy(false); }
  };
  return (
    <Modal open={open} onClose={onClose} title={`Reclassify ${villain.name}`}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="New threat level">
          <div className="grid grid-cols-4 gap-2">{LEVELS.map((l) => (
            <button type="button" key={l} onClick={() => setLevel(l)} className="rounded-lg border px-2 py-2 text-sm font-semibold transition"
              style={level === l ? { color: LEVEL_COLOR[l], borderColor: LEVEL_COLOR[l], background: LEVEL_COLOR[l] + '22' } : { color: '#a8a29e', borderColor: '#3a2e24' }}>{l}</button>))}</div>
        </Field>
        <Field label="Reason *" error={err}><textarea className="input min-h-[90px]" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="What justifies this change?" autoFocus /></Field>
        <div className="flex justify-end gap-2"><button type="button" className="btn-ghost" onClick={onClose}>Cancel</button><button className="btn-primary" disabled={busy}>{busy && <Spinner />}Save classification</button></div>
      </form>
    </Modal>
  );
}

function ReportModal({ open, onClose, villainId, defaultLoc, onDone }) {
  const [f, setF] = useState({ type: 'Sighting', description: '', location: '', reported_at: '' });
  const [coords, setCoords] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) { setF({ type: 'Sighting', description: '', location: defaultLoc || '', reported_at: '' }); setCoords(null); setErr(''); } }, [open, defaultLoc]);
  const set = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    if (!f.description.trim()) return setErr('Description is required');
    setBusy(true);
    try {
      const payload = {
        type: f.type,
        description: f.description.trim(),
        location: f.location.trim(),
        reported_at: toISO(f.reported_at),
      };
      if (coords) {
        payload.latitude = coords.latitude;
        payload.longitude = coords.longitude;
        payload.location_accuracy = coords.location_accuracy;
        payload.location_source = coords.location_source;
      }
      await VillainAPI.addReport(villainId, payload);
      toast.success('Report logged'); onDone();
    } catch (e2) { toast.error(errMsg(e2)); } finally { setBusy(false); }
  };
  return (
    <Modal open={open} onClose={onClose} title="Add intelligence report">
      <form onSubmit={submit} className="space-y-4">
        <Field label="Type"><div className="grid grid-cols-2 gap-2">{['Sighting', 'Eyewitness'].map((t) => (
          <button type="button" key={t} onClick={() => setF((p) => ({ ...p, type: t }))} className={`rounded-lg border px-3 py-2 text-sm font-semibold transition ${f.type === t ? 'border-flame-500 bg-flame-500/15 text-flame-300' : 'border-ink-600 text-stone-400'}`}>{t}</button>))}</div></Field>
        <Field label="Description *" error={err}><textarea className="input min-h-[100px]" value={f.description} onChange={set('description')} placeholder="What was seen or reported?" autoFocus /></Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Location"><input className="input" value={f.location} onChange={set('location')} /></Field>
          <Field label="When" hint="Leave empty for now"><input type="datetime-local" className="input" value={f.reported_at} onChange={set('reported_at')} /></Field>
        </div>
        <LocationPicker value={coords} onChange={setCoords} disabled={busy} />
        <div className="flex justify-end gap-2"><button type="button" className="btn-ghost" onClick={onClose}>Cancel</button><button className="btn-primary" disabled={busy}>{busy && <Spinner />}Log report</button></div>
      </form>
    </Modal>
  );
}

function ReportLocationModal({ open, onClose, report, onDone }) {
  const [location, setLocation] = useState('');
  const [coords, setCoords] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open || !report) return;
    setLocation(report.location || '');
    setCoords(
      report.latitude != null && report.longitude != null
        ? {
            latitude: report.latitude,
            longitude: report.longitude,
            location_accuracy: report.location_accuracy || 'approximate',
            location_source: report.location_source || 'map_picker',
          }
        : null
    );
  }, [open, report]);

  const submit = async (e) => {
    e.preventDefault();
    if (!report) return;
    setBusy(true);
    try {
      const payload = { location: location.trim() };
      if (coords) {
        payload.latitude = coords.latitude;
        payload.longitude = coords.longitude;
        payload.location_accuracy = coords.location_accuracy;
        payload.location_source = coords.location_source;
      } else if (report.latitude != null) {
        payload.clear_coordinates = true;
      }
      await ReportAPI.update(report.id, payload);
      toast.success('Report location updated');
      onDone();
    } catch (e2) { toast.error(errMsg(e2)); } finally { setBusy(false); }
  };

  return (
    <Modal open={open} onClose={onClose} title="Update report location">
      <form onSubmit={submit} className="space-y-4">
        <Field label="Location description"><input className="input" value={location} onChange={(e) => setLocation(e.target.value)} /></Field>
        <LocationPicker value={coords} onChange={setCoords} disabled={busy} />
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn-primary" disabled={busy}>{busy && <Spinner />}Save location</button>
        </div>
      </form>
    </Modal>
  );
}

function LinkModal({ open, onClose, villain, onDone }) {
  const [all, setAll] = useState(null);
  const [sel, setSel] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) { setSel(''); setAll(null); IncidentAPI.list().then(setAll).catch((e) => toast.error(errMsg(e))); } }, [open]);
  const linked = new Set(villain.incidents.map((i) => i.id));
  const options = (all || []).filter((i) => !linked.has(i.id));

  const submit = async (e) => {
    e.preventDefault();
    if (!sel) return toast.error('Select an incident');
    setBusy(true);
    try { await IncidentAPI.link(sel, villain.id); toast.success('Incident linked'); onDone(); }
    catch (e2) { toast.error(errMsg(e2)); } finally { setBusy(false); }
  };
  return (
    <Modal open={open} onClose={onClose} title="Link to an incident">
      {!all ? <PageLoader label="Loading incidents..." /> : options.length === 0 ? (
        <p className="text-sm text-stone-400">There are no other incidents to link. Create one from the Incidents page.</p>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <Field label="Incident"><select className="input" value={sel} onChange={(e) => setSel(e.target.value)}>
            <option value="">Select an incident...</option>{options.map((i) => <option key={i.id} value={i.id}>{i.title}{i.location ? ` (${i.location})` : ''}</option>)}</select></Field>
          <div className="flex justify-end gap-2"><button type="button" className="btn-ghost" onClick={onClose}>Cancel</button><button className="btn-primary" disabled={busy}>{busy && <Spinner />}Link</button></div>
        </form>)}
    </Modal>
  );
}
