import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Network as NetIcon, Siren, Skull } from 'lucide-react';
import { VillainAPI, IncidentAPI, errMsg } from '../services/api';
import { LEVEL_COLOR } from '../lib/constants';
import { EmptyState, ErrorState, PageHeader, PageLoader } from '../components/ui';

// Relationship graph: villains (outer ring) connected to incidents (inner ring).
// Built client-side from GET /villains, GET /incidents and GET /incidents/:id.
export default function Network() {
  const nav = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [hover, setHover] = useState(null); // 'v-1' | 'i-3'

  const load = () => {
    setError('');
    Promise.all([VillainAPI.list(), IncidentAPI.list()])
      .then(async ([villains, incidents]) => {
        const details = await Promise.all(incidents.map((i) => IncidentAPI.get(i.id)));
        setData({ villains, incidents: details });
      })
      .catch((e) => setError(errMsg(e)));
  };
  useEffect(load, []);

  const graph = useMemo(() => {
    if (!data) return null;
    const W = 760, H = 560, cx = W / 2, cy = H / 2;
    const linked = new Set();
    const edges = [];
    data.incidents.forEach((i) => i.villains.forEach((v) => { edges.push({ v: v.id, i: i.id }); linked.add(v.id); }));
    const vs = data.villains;
    const vNodes = vs.map((v, k) => {
      const a = (k / Math.max(vs.length, 1)) * Math.PI * 2 - Math.PI / 2;
      return { ...v, key: `v-${v.id}`, x: cx + Math.cos(a) * 230, y: cy + Math.sin(a) * 215, linked: linked.has(v.id) };
    });
    const ins = data.incidents;
    const iNodes = ins.map((i, k) => {
      const a = (k / Math.max(ins.length, 1)) * Math.PI * 2 - Math.PI / 2 + 0.4;
      const r = ins.length === 1 ? 0 : 95;
      return { ...i, key: `i-${i.id}`, x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r };
    });
    // Villains that share at least one incident are "connected"
    const pairs = [];
    data.incidents.forEach((i) => {
      for (let a = 0; a < i.villains.length; a++) for (let b = a + 1; b < i.villains.length; b++) {
        pairs.push({ a: i.villains[a], b: i.villains[b], incident: i.title });
      }
    });
    return { W, H, vNodes, iNodes, edges, pairs };
  }, [data]);

  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!data) return <PageLoader label="Mapping connections..." />;
  if (data.villains.length === 0 || data.incidents.length === 0) {
    return (<><PageHeader eyebrow="Link analysis" title="Connection Graph" />
      <EmptyState title="Not enough data to draw connections" hint="Add villains and incidents, then link them to see the network." /></>);
  }

  const { W, H, vNodes, iNodes, edges, pairs } = graph;
  const vMap = Object.fromEntries(vNodes.map((n) => [n.id, n]));
  const iMap = Object.fromEntries(iNodes.map((n) => [n.id, n]));
  const active = (e) => hover && (hover === `v-${e.v}` || hover === `i-${e.i}`);
  const dim = (key) => {
    if (!hover) return false;
    if (hover === key) return false;
    return !edges.some((e) => (hover === `v-${e.v}` && key === `i-${e.i}`) || (hover === `i-${e.i}` && key === `v-${e.v}`));
  };

  return (
    <>
      <PageHeader eyebrow="Link analysis" title="Connection Graph" subtitle="Hover a node to trace links · click a villain to open the case file" />
      <div className="grid gap-4 lg:grid-cols-3">
        <section className="card overflow-hidden p-2 lg:col-span-2 animate-fadeUp">
          <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Villain and incident relationship graph">
            <circle cx={W / 2} cy={H / 2} r="215" fill="none" stroke="#3a2e24" strokeDasharray="3 6" />
            {edges.map((e, k) => {
              const a = vMap[e.v], b = iMap[e.i];
              if (!a || !b) return null;
              return <line key={k} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={active(e) ? '#ff7a0d' : '#ff7a0d'} strokeOpacity={hover ? (active(e) ? 1 : 0.08) : 0.35} strokeWidth={active(e) ? 2.5 : 1.3} />;
            })}
            {iNodes.map((n) => (
              <g key={n.key} opacity={dim(n.key) ? 0.25 : 1} onMouseEnter={() => setHover(n.key)} onMouseLeave={() => setHover(null)} className="transition-opacity">
                <rect x={n.x - 11} y={n.y - 11} width="22" height="22" rx="5" fill="#1a1511" stroke="#ffc233" strokeWidth="2" transform={`rotate(45 ${n.x} ${n.y})`} />
                <text x={n.x} y={n.y + 26} textAnchor="middle" fontSize="10" fill="#ffc233">{n.title.length > 20 ? n.title.slice(0, 19) + '…' : n.title}</text>
              </g>))}
            {vNodes.map((n) => (
              <g key={n.key} opacity={dim(n.key) ? 0.25 : 1} onMouseEnter={() => setHover(n.key)} onMouseLeave={() => setHover(null)}
                 onClick={() => nav(`/villains/${n.id}`)} className="cursor-pointer transition-opacity">
                <circle cx={n.x} cy={n.y} r={n.linked ? 17 : 12} fill="#120f0c" stroke={LEVEL_COLOR[n.threat_level]} strokeWidth="3" />
                <circle cx={n.x} cy={n.y} r="5" fill={LEVEL_COLOR[n.threat_level]} />
                <text x={n.x} y={n.y + (n.y > H / 2 ? 33 : -24)} textAnchor="middle" fontSize="11" fontWeight="600" fill="#e7e5e4">{n.name}</text>
              </g>))}
          </svg>
          <div className="flex flex-wrap items-center gap-4 border-t border-ink-700 px-4 py-3 text-xs text-stone-400">
            <span className="flex items-center gap-1.5"><Skull size={13} className="text-flame-400" />Villain (ring colour = threat)</span>
            <span className="flex items-center gap-1.5"><Siren size={13} className="text-gold-400" />Incident</span>
            {Object.entries(LEVEL_COLOR).map(([l, c]) => <span key={l} className="flex items-center gap-1"><span className="h-2 w-2 rounded-full" style={{ background: c }} />{l}</span>)}
          </div>
        </section>

        <section className="card p-5 animate-fadeUp">
          <p className="eyebrow mb-3 flex items-center gap-2"><NetIcon size={13} /> Hidden connections</p>
          {pairs.length === 0 ? <p className="text-sm text-stone-500">No two villains share an incident yet.</p> : (
            <ul className="space-y-3">{pairs.map((p, k) => (
              <li key={k} className="rounded-lg border border-ink-600 bg-ink-800 p-3 text-sm">
                <p className="font-semibold text-stone-100">{p.a.name} <span className="text-flame-500">↔</span> {p.b.name}</p>
                <p className="mt-0.5 text-xs text-stone-500">Both involved in “{p.incident}”</p>
              </li>))}</ul>)}
          <p className="mt-4 text-xs text-stone-500">{vNodes.filter((n) => !n.linked).length} villain(s) not yet linked to any incident.</p>
        </section>
      </div>
    </>
  );
}
