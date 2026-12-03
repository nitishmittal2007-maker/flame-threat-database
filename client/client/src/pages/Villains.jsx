import { useCallback, useEffect, useState } from 'react';
import { Plus, Search, X, SlidersHorizontal } from 'lucide-react';
import toast from 'react-hot-toast';
import { VillainAPI, errMsg } from '../services/api';
import useDebounce from '../hooks/useDebounce';
import { LEVELS, STATUSES, LEVEL_COLOR } from '../lib/constants';
import VillainCard from '../components/VillainCard';
import VillainForm from '../components/VillainForm';
import { Drawer, EmptyState, ErrorState, PageHeader, Skeleton } from '../components/ui';

export default function Villains() {
  const [q, setQ] = useState('');
  const [level, setLevel] = useState('');
  const [status, setStatus] = useState('');
  const [location, setLocation] = useState('');
  const [list, setList] = useState(null);
  const [error, setError] = useState('');
  const [creating, setCreating] = useState(false);
  const dq = useDebounce(q);
  const dloc = useDebounce(location);

  const load = useCallback(() => {
    setError('');
    const params = {};
    if (dq) params.q = dq;
    if (level) params.level = level;
    if (status) params.status = status;
    if (dloc) params.location = dloc;
    VillainAPI.list(params).then(setList).catch((e) => setError(errMsg(e)));
  }, [dq, level, status, dloc]);

  useEffect(load, [load]);

  const filtered = !!(q || level || status || location);
  const clear = () => { setQ(''); setLevel(''); setStatus(''); setLocation(''); };

  const create = async (body) => {
    try {
      await VillainAPI.create(body);
      toast.success(`${body.name} added to the database`);
      setCreating(false);
      load();
    } catch (e) { toast.error(errMsg(e)); }
  };

  return (
    <>
      <PageHeader
        eyebrow="Intelligence repository"
        title="Villain Profiles"
        subtitle="Search by name, alias, ability or location"
        actions={<button className="btn-primary" onClick={() => setCreating(true)}><Plus size={16} /> New profile</button>}
      />

      <div className="card mb-6 space-y-3 p-4 animate-fadeUp">
        <div className="flex flex-wrap gap-3">
          <div className="relative min-w-[220px] flex-1">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-500" />
            <input className="input !pl-9" placeholder="Search name, alias, ability, location..." value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <input className="input w-full sm:w-44" placeholder="Filter by location" value={location} onChange={(e) => setLocation(e.target.value)} />
          <select className="input w-full sm:w-36" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All statuses</option>{STATUSES.map((s) => <option key={s}>{s}</option>)}
          </select>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SlidersHorizontal size={14} className="text-flame-500" />
          <button onClick={() => setLevel('')} className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${!level ? 'border-flame-500 bg-flame-500/15 text-flame-300' : 'border-ink-600 text-stone-400 hover:border-flame-500/50'}`}>All levels</button>
          {LEVELS.map((l) => (
            <button key={l} onClick={() => setLevel(level === l ? '' : l)}
              className="rounded-full border px-3 py-1 text-xs font-semibold transition"
              style={level === l ? { color: LEVEL_COLOR[l], borderColor: LEVEL_COLOR[l], background: LEVEL_COLOR[l] + '22' } : { color: '#a8a29e', borderColor: '#3a2e24' }}>
              {l}
            </button>
          ))}
          {filtered && <button onClick={clear} className="ml-auto flex items-center gap-1 text-xs text-stone-400 hover:text-flame-400"><X size={13} /> Clear filters</button>}
        </div>
      </div>

      {error ? <ErrorState message={error} onRetry={load} /> : !list ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-36" />)}</div>
      ) : list.length === 0 ? (
        <EmptyState
          title={filtered ? 'No villains match your search' : 'No villains recorded yet'}
          hint={filtered ? 'Try different keywords or clear the filters.' : 'Create the first profile to start building intelligence.'}
          action={filtered ? <button className="btn-ghost mt-2" onClick={clear}>Clear filters</button> : <button className="btn-primary mt-2" onClick={() => setCreating(true)}><Plus size={16} /> New profile</button>}
        />
      ) : (
        <>
          <p className="mb-3 text-xs text-stone-500">{list.length} result{list.length !== 1 && 's'}</p>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{list.map((v, i) => <VillainCard key={v.id} v={v} index={i} />)}</div>
        </>
      )}

      <Drawer open={creating} onClose={() => setCreating(false)} title="New villain profile">
        <VillainForm mode="create" onSubmit={create} onCancel={() => setCreating(false)} />
      </Drawer>
    </>
  );
}
