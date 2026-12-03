import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Skull, Siren, FileText, Flame, ArrowRight, MapPin } from 'lucide-react';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from 'recharts';
import { StatsAPI, VillainAPI, IncidentAPI, errMsg } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { LEVELS, LEVEL_COLOR, fmtDate } from '../lib/constants';
import { ErrorState, PageHeader, Skeleton, ThreatBadge, EmptyState } from '../components/ui';

const WEIGHT = { Low: 1, Medium: 2, High: 3, Critical: 4 };

function StatCard({ icon: Icon, label, value, to, delay }) {
  return (
    <Link to={to} style={{ animationDelay: `${delay}ms` }} className="card card-hover flex items-center gap-4 p-5 animate-fadeUp">
      <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-flame-500/15 text-flame-400"><Icon size={22} /></div>
      <div>
        <p className="font-display text-3xl font-bold text-stone-100">{value}</p>
        <p className="text-xs uppercase tracking-wider text-stone-400">{label}</p>
      </div>
    </Link>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  const load = () => {
    setError('');
    Promise.all([StatsAPI.get(), VillainAPI.list(), IncidentAPI.list()])
      .then(([stats, villains, incidents]) => setData({ stats, villains, incidents }))
      .catch((e) => setError(errMsg(e)));
  };
  useEffect(load, []);

  // Heat map: weight each villain's last known location by threat level
  const zones = useMemo(() => {
    if (!data) return [];
    const m = {};
    data.villains.forEach((v) => {
      const k = v.last_known_location || 'Unknown';
      m[k] = m[k] || { score: 0, count: 0 };
      m[k].score += WEIGHT[v.threat_level];
      m[k].count += 1;
    });
    data.incidents.forEach((i) => {
      if (!i.location) return;
      m[i.location] = m[i.location] || { score: 0, count: 0 };
      m[i.location].score += 1;
    });
    return Object.entries(m).map(([name, x]) => ({ name, ...x })).sort((a, b) => b.score - a.score).slice(0, 6);
  }, [data]);

  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!data) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-16 w-1/2" />
        <div className="grid gap-4 sm:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-24" />)}</div>
        <div className="grid gap-4 lg:grid-cols-2"><Skeleton className="h-72" /><Skeleton className="h-72" /></div>
      </div>
    );
  }

  const { stats, villains, incidents } = data;
  const pie = LEVELS.map((l) => ({ name: l, value: stats.by_threat_level[l] || 0 })).filter((d) => d.value > 0);
  const top = villains.filter((v) => v.threat_level === 'Critical' || v.threat_level === 'High').slice(0, 5);
  const maxScore = zones[0]?.score || 1;
  const critical = stats.by_threat_level.Critical || 0;

  return (
    <>
      <PageHeader eyebrow="Command centre" title={`Welcome, ${user.name.split(' ')[0]}`} subtitle="Here is where New York City stands right now" />

      {critical > 0 && (
        <div className="mb-6 flex items-center gap-3 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200 animate-fadeUp">
          <Flame className="shrink-0 text-red-400" size={20} />
          <span><b>{critical}</b> critical-level {critical === 1 ? 'threat is' : 'threats are'} on file.</span>
          <Link to="/villains" className="ml-auto whitespace-nowrap text-xs font-semibold text-red-300 hover:underline">Review →</Link>
        </div>
      )}

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard icon={Skull} label="Villains tracked" value={stats.villains} to="/villains" delay={0} />
        <StatCard icon={Siren} label="Incidents logged" value={stats.incidents} to="/incidents" delay={60} />
        <StatCard icon={FileText} label="Intel reports" value={stats.reports} to="/villains" delay={120} />
      </div>

      <div className="mb-6 grid gap-4 lg:grid-cols-5">
        <section className="card p-5 lg:col-span-2 animate-fadeUp">
          <p className="eyebrow mb-3">Threat distribution</p>
          {pie.length === 0 ? <p className="py-10 text-center text-sm text-stone-500">No data yet</p> : (
            <>
              <div className="h-48">
                <ResponsiveContainer>
                  <PieChart>
                    <Pie data={pie} dataKey="value" innerRadius={50} outerRadius={80} paddingAngle={3} stroke="none">
                      {pie.map((d) => <Cell key={d.name} fill={LEVEL_COLOR[d.name]} />)}
                    </Pie>
                    <Tooltip contentStyle={{ background: '#1a1511', border: '1px solid #3a2e24', borderRadius: 8, color: '#e7e5e4' }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {LEVELS.map((l) => (
                  <div key={l} className="flex items-center justify-between rounded-lg bg-ink-800 px-3 py-1.5 text-xs">
                    <span className="flex items-center gap-2 text-stone-300"><span className="h-2 w-2 rounded-full" style={{ background: LEVEL_COLOR[l] }} />{l}</span>
                    <b className="text-stone-100">{stats.by_threat_level[l] || 0}</b>
                  </div>
                ))}
              </div>
            </>
          )}
        </section>

        <section className="card p-5 lg:col-span-3 animate-fadeUp">
          <p className="eyebrow mb-3">Threat heat map · hot zones</p>
          {zones.length === 0 ? <p className="py-10 text-center text-sm text-stone-500">No locations recorded yet</p> : (
            <ul className="space-y-3">
              {zones.map((z) => {
                const pct = Math.max(8, (z.score / maxScore) * 100);
                return (
                  <li key={z.name}>
                    <div className="mb-1 flex items-center justify-between text-sm">
                      <span className="flex items-center gap-1.5 text-stone-200"><MapPin size={13} className="text-flame-500" />{z.name}</span>
                      <span className="text-xs text-stone-500">{z.count} villain{z.count !== 1 && 's'} · score {z.score}</span>
                    </div>
                    <div className="h-2.5 overflow-hidden rounded-full bg-ink-700">
                      <div className="h-full rounded-full bg-gradient-to-r from-gold-500 via-flame-500 to-red-500 transition-all duration-700" style={{ width: `${pct}%` }} />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          <p className="mt-4 text-[11px] text-stone-500">Score = villain threat weight (Low 1 → Critical 4) + incidents at that location.</p>
        </section>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card p-5 animate-fadeUp">
          <div className="mb-3 flex items-center justify-between"><p className="eyebrow">Highest threats</p><Link to="/villains" className="flex items-center gap-1 text-xs text-flame-400 hover:underline">All villains <ArrowRight size={12} /></Link></div>
          {top.length === 0 ? <p className="py-6 text-center text-sm text-stone-500">No high-level threats on file.</p> : (
            <ul className="divide-y divide-ink-700">
              {top.map((v) => (
                <li key={v.id}><Link to={`/villains/${v.id}`} className="flex items-center justify-between gap-3 py-2.5 hover:text-flame-300">
                  <span className="truncate font-medium">{v.name}</span><ThreatBadge level={v.threat_level} pulse={false} />
                </Link></li>
              ))}
            </ul>
          )}
        </section>

        <section className="card p-5 animate-fadeUp">
          <div className="mb-3 flex items-center justify-between"><p className="eyebrow">Recent incidents</p><Link to="/incidents" className="flex items-center gap-1 text-xs text-flame-400 hover:underline">All incidents <ArrowRight size={12} /></Link></div>
          {incidents.length === 0 ? <p className="py-6 text-center text-sm text-stone-500">No incidents logged.</p> : (
            <ul className="divide-y divide-ink-700">
              {incidents.slice(0, 5).map((i) => (
                <li key={i.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0"><p className="truncate font-medium text-stone-100">{i.title}</p><p className="text-xs text-stone-500">{i.location || 'Unknown location'} · {fmtDate(i.occurred_at)}</p></div>
                  <span className="shrink-0 rounded-md bg-flame-500/10 px-2 py-0.5 text-xs text-flame-300">{i.villain_count} linked</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
