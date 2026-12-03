import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { MapContainer, Marker, Polyline, Popup, TileLayer, useMap } from 'react-leaflet';
import MarkerClusterGroup from 'react-leaflet-cluster';
import L from 'leaflet';
import 'leaflet.heat';
import {
  SlidersHorizontal, X, Skull, Siren, Eye, Flame, MapPin, Calendar,
  ExternalLink, Link2, RefreshCw, AlertCircle, Layers, Search, ChevronDown, ChevronUp,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { IncidentAPI, MapAPI, ReportAPI, VillainAPI, errMsg } from '../services/api';
import { LEVELS, LEVEL_COLOR, STATUSES, fmtDate, fmtDateTime } from '../lib/constants';
import {
  OSM_ATTRIBUTION, OSM_TILE_URL, getIncidentIcon, getReportIcon, getVillainIcon,
} from '../lib/leafletSetup';
import VillainImage from '../components/VillainImage';
import LocationPicker from '../components/LocationPicker';
import {
  Drawer, ErrorState, Modal, PageHeader, PageLoader, Spinner, StatusBadge, ThreatBadge,
} from '../components/ui';

const DEFAULT_CENTER = [40.7128, -74.006];

function MapController({ points, triggerResize }) {
  const map = useMap();

  useEffect(() => {
    const t = setTimeout(() => map.invalidateSize(), 150);
    const container = map.getContainer();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => map.invalidateSize()) : null;
    if (ro && container) ro.observe(container);
    return () => {
      clearTimeout(t);
      ro?.disconnect();
    };
  }, [map, triggerResize]);

  useEffect(() => {
    if (points.length === 0) return;
    if (points.length === 1) {
      map.setView(points[0], 12, { animate: true });
      return;
    }
    const bounds = L.latLngBounds(points);
    map.fitBounds(bounds, { padding: [45, 45], maxZoom: 13 });
  }, [map, points]);

  return null;
}

function HeatmapLayer({ incidents }) {
  const map = useMap();

  useEffect(() => {
    if (!incidents.length || typeof L.heatLayer !== 'function') return;
    // Intensity weights by linked-villain count (1 base + 0.25 per linked villain, capped at 2.0)
    const heatPoints = incidents.map((i) => [
      Number(i.latitude),
      Number(i.longitude),
      Math.min(1 + (i.villain_count || 0) * 0.25, 2.0),
    ]);
    const layer = L.heatLayer(heatPoints, {
      radius: 28,
      blur: 20,
      maxZoom: 15,
      gradient: { 0.25: '#facc15', 0.6: '#fb923c', 1.0: '#ef4444' },
    }).addTo(map);

    return () => {
      map.removeLayer(layer);
    };
  }, [map, incidents]);

  return null;
}

const INITIAL_FILTERS = {
  levels: [],
  types: ['villains', 'incidents', 'reports'],
  statuses: [],
  reportTypes: [],
  datePreset: 'all', // all | today | 7d | 30d | custom
  dateFrom: '',
  dateTo: '',
  q: '',
};

export default function ThreatMap() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [showFiltersMobile, setShowFiltersMobile] = useState(false);
  const [showHeatmap, setShowHeatmap] = useState(false);
  const [showRelated, setShowRelated] = useState(false);
  const [selected, setSelected] = useState(null); // { kind: 'villain'|'incident'|'report', record }
  const [unmappedOpen, setUnmappedOpen] = useState(false);
  const [assignTarget, setAssignTarget] = useState(null); // { kind, record }

  const load = useCallback(() => {
    setError('');
    MapAPI.records()
      .then((res) => {
        setData(res);
        setSelected((prev) => {
          if (!prev) return null;
          const list = prev.kind === 'villain' ? res.villains : prev.kind === 'incident' ? res.incidents : res.reports;
          const updated = list.find((r) => r.id === prev.record.id);
          return updated ? { kind: prev.kind, record: updated } : null;
        });
      })
      .catch((e) => setError(errMsg(e)));
  }, []);

  useEffect(load, [load]);

  const toggleArr = (key, val) => {
    setFilters((prev) => {
      const cur = prev[key];
      const next = cur.includes(val) ? cur.filter((x) => x !== val) : [...cur, val];
      return { ...prev, [key]: next };
    });
  };

  const dateBounds = useMemo(() => {
    const now = new Date();
    if (filters.datePreset === 'today') {
      const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      return { from: start, to: null };
    }
    if (filters.datePreset === '7d') {
      return { from: new Date(now.getTime() - 7 * 86400000), to: null };
    }
    if (filters.datePreset === '30d') {
      return { from: new Date(now.getTime() - 30 * 86400000), to: null };
    }
    if (filters.datePreset === 'custom') {
      return {
        from: filters.dateFrom ? new Date(filters.dateFrom) : null,
        to: filters.dateTo ? new Date(filters.dateTo + 'T23:59:59.999') : null,
      };
    }
    return { from: null, to: null };
  }, [filters.datePreset, filters.dateFrom, filters.dateTo]);

  const filtered = useMemo(() => {
    if (!data) return { villains: [], incidents: [], reports: [] };
    const q = filters.q.trim().toLowerCase();
    const inDate = (dt) => {
      if (!dateBounds.from && !dateBounds.to) return true;
      if (!dt) return false;
      const t = new Date(dt).getTime();
      if (dateBounds.from && t < dateBounds.from.getTime()) return false;
      if (dateBounds.to && t > dateBounds.to.getTime()) return false;
      return true;
    };

    const villains = filters.types.includes('villains')
      ? data.villains.filter((v) => {
          if (filters.levels.length && !filters.levels.includes(v.threat_level)) return false;
          if (filters.statuses.length && !filters.statuses.includes(v.status)) return false;
          if (q && !(v.last_known_location || '').toLowerCase().includes(q) && !v.name.toLowerCase().includes(q)) return false;
          if (!inDate(v.updated_at)) return false;
          return true;
        })
      : [];

    const incidents = filters.types.includes('incidents')
      ? data.incidents.filter((i) => {
          if (filters.levels.length && !(i.linked_villains || []).some((lv) => filters.levels.includes(lv.threat_level))) return false;
          if (filters.statuses.length && !(i.linked_villains || []).some((lv) => filters.statuses.includes(lv.status))) return false;
          if (q && !(i.location || '').toLowerCase().includes(q) && !i.title.toLowerCase().includes(q)) return false;
          if (!inDate(i.occurred_at)) return false;
          return true;
        })
      : [];

    const reports = filters.types.includes('reports')
      ? data.reports.filter((r) => {
          if (filters.reportTypes.length && !filters.reportTypes.includes(r.type)) return false;
          if (filters.levels.length && !filters.levels.includes(r.villain_threat_level)) return false;
          if (filters.statuses.length && !filters.statuses.includes(r.villain_status)) return false;
          if (q && !(r.location || '').toLowerCase().includes(q) && !(r.villain_name || '').toLowerCase().includes(q)) return false;
          if (!inDate(r.reported_at)) return false;
          return true;
        })
      : [];

    return { villains, incidents, reports };
  }, [data, filters, dateBounds]);

  // Incident relationships derived strictly from shared villains in villain_incidents
  const relatedLinks = useMemo(() => {
    if (!showRelated || filtered.incidents.length < 2) return { lines: [], linkedIds: new Set() };
    const lines = [];
    const linkedIds = new Set();
    const byVillain = new Map();

    filtered.incidents.forEach((inc) => {
      (inc.linked_villains || []).forEach((v) => {
        if (!byVillain.has(v.id)) byVillain.set(v.id, { villain: v, incidents: [] });
        byVillain.get(v.id).incidents.push(inc);
      });
    });

    const seenPairs = new Set();
    byVillain.forEach(({ villain, incidents }) => {
      if (incidents.length < 2) return;
      for (let a = 0; a < incidents.length; a++) {
        for (let b = a + 1; b < incidents.length; b++) {
          const i1 = incidents[a];
          const i2 = incidents[b];
          const pairKey = i1.id < i2.id ? `${i1.id}-${i2.id}` : `${i2.id}-${i1.id}`;
          linkedIds.add(i1.id);
          linkedIds.add(i2.id);
          if (!seenPairs.has(pairKey)) {
            seenPairs.add(pairKey);
            lines.push({
              key: pairKey,
              positions: [
                [Number(i1.latitude), Number(i1.longitude)],
                [Number(i2.latitude), Number(i2.longitude)],
              ],
              sharedVillain: villain.name,
            });
          }
        }
      }
    });
    return { lines, linkedIds };
  }, [showRelated, filtered.incidents]);

  const mapPoints = useMemo(() => {
    const pts = [];
    filtered.villains.forEach((v) => pts.push([Number(v.latitude), Number(v.longitude)]));
    filtered.incidents.forEach((i) => pts.push([Number(i.latitude), Number(i.longitude)]));
    filtered.reports.forEach((r) => pts.push([Number(r.latitude), Number(r.longitude)]));
    return pts;
  }, [filtered]);

  const hasActiveFilters =
    filters.levels.length > 0 ||
    filters.types.length !== 3 ||
    filters.statuses.length > 0 ||
    filters.reportTypes.length > 0 ||
    filters.datePreset !== 'all' ||
    filters.q.trim() !== '';

  const clearFilters = () => setFilters(INITIAL_FILTERS);

  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!data) return <PageLoader label="Loading geographical intelligence..." />;

  const criticalCount = filtered.villains.filter((v) => v.threat_level === 'Critical').length;
  const totalUnmapped = data.counts?.total_unmapped || 0;

  return (
    <div className="space-y-4 overflow-x-hidden">
      <PageHeader
        eyebrow="Geospatial intelligence"
        title="Threat Intelligence Map"
        subtitle="OpenStreetMap operational view of villains, incidents, and field sightings"
        actions={
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setUnmappedOpen(true)} className="btn-ghost text-xs">
              <AlertCircle size={15} className="text-amber-400" />
              Records Without Coordinates ({totalUnmapped})
            </button>
            <button type="button" onClick={load} className="btn-ghost text-xs">
              <RefreshCw size={14} /> Refresh
            </button>
          </div>
        }
      />

      {/* Top stats bar */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <StatChip label="Mapped Villains" value={filtered.villains.length} icon={<Skull size={15} className="text-flame-400" />} />
        <StatChip label="Mapped Incidents" value={filtered.incidents.length} icon={<Siren size={15} className="text-gold-400" />} />
        <StatChip label="Mapped Reports" value={filtered.reports.length} icon={<Eye size={15} className="text-sky-400" />} />
        <StatChip label="Critical Threats" value={criticalCount} icon={<Flame size={15} className="text-red-400" />} highlight />
        <button
          type="button"
          onClick={() => setUnmappedOpen(true)}
          className="card col-span-2 flex items-center justify-between p-3 text-left transition hover:border-flame-500/60 sm:col-span-1"
        >
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-400">Unmapped Records</p>
            <p className="font-display text-xl font-bold text-amber-300">{totalUnmapped}</p>
          </div>
          <MapPin size={16} className="text-amber-400" />
        </button>
      </div>

      {/* Mobile filter toggle */}
      <div className="flex items-center justify-between lg:hidden">
        <button
          type="button"
          onClick={() => setShowFiltersMobile((s) => !s)}
          className="btn-ghost w-full justify-between text-xs"
        >
          <span className="flex items-center gap-2"><SlidersHorizontal size={14} className="text-flame-400" /> Filters &amp; Map Layers</span>
          {showFiltersMobile ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
        </button>
      </div>

      {/* Main 3-column intelligence layout */}
      <div className="grid gap-4 lg:grid-cols-12">
        {/* Left filter sidebar */}
        <aside className={`card space-y-4 p-4 lg:col-span-3 ${showFiltersMobile ? 'block' : 'hidden lg:block'}`}>
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-flame-400">
              <SlidersHorizontal size={14} /> Filters
            </h2>
            {hasActiveFilters && (
              <button type="button" onClick={clearFilters} className="text-xs text-stone-400 hover:text-flame-400">
                Clear All Filters
              </button>
            )}
          </div>

          {/* Location search */}
          <div className="relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-500" />
            <input
              className="input !py-1.5 !pl-8 text-xs"
              placeholder="Search location or name..."
              value={filters.q}
              onChange={(e) => setFilters((p) => ({ ...p, q: e.target.value }))}
            />
          </div>

          {/* Record types */}
          <div>
            <p className="label">Record types</p>
            <div className="flex flex-wrap gap-1.5">
              {[
                { key: 'villains', label: 'Villains' },
                { key: 'incidents', label: 'Incidents' },
                { key: 'reports', label: 'Reports' },
              ].map((t) => (
                <FilterPill
                  key={t.key}
                  active={filters.types.includes(t.key)}
                  onClick={() => toggleArr('types', t.key)}
                  label={t.label}
                />
              ))}
            </div>
          </div>

          {/* Threat levels */}
          <div>
            <p className="label">Threat levels</p>
            <div className="flex flex-wrap gap-1.5">
              {LEVELS.map((l) => (
                <button
                  type="button"
                  key={l}
                  onClick={() => toggleArr('levels', l)}
                  className="rounded-full border px-2.5 py-1 text-xs font-semibold transition"
                  style={
                    filters.levels.includes(l)
                      ? { color: LEVEL_COLOR[l], borderColor: LEVEL_COLOR[l], background: LEVEL_COLOR[l] + '22' }
                      : { color: '#a8a29e', borderColor: '#3a2e24' }
                  }
                >
                  {l}
                </button>
              ))}
            </div>
          </div>

          {/* Villain status */}
          <div>
            <p className="label">Villain status</p>
            <div className="flex flex-wrap gap-1.5">
              {STATUSES.map((s) => (
                <FilterPill
                  key={s}
                  active={filters.statuses.includes(s)}
                  onClick={() => toggleArr('statuses', s)}
                  label={s}
                />
              ))}
            </div>
          </div>

          {/* Report types */}
          <div>
            <p className="label">Report types</p>
            <div className="flex flex-wrap gap-1.5">
              {['Sighting', 'Eyewitness'].map((rt) => (
                <FilterPill
                  key={rt}
                  active={filters.reportTypes.includes(rt)}
                  onClick={() => toggleArr('reportTypes', rt)}
                  label={rt}
                />
              ))}
            </div>
          </div>

          {/* Date filter */}
          <div>
            <p className="label">Date range</p>
            <select
              className="input !py-1.5 text-xs"
              value={filters.datePreset}
              onChange={(e) => setFilters((p) => ({ ...p, datePreset: e.target.value }))}
            >
              <option value="all">All time</option>
              <option value="today">Today</option>
              <option value="7d">Last 7 days</option>
              <option value="30d">Last 30 days</option>
              <option value="custom">Custom date range</option>
            </select>
            {filters.datePreset === 'custom' && (
              <div className="mt-2 grid grid-cols-2 gap-2">
                <input
                  type="date"
                  className="input !py-1 text-xs"
                  value={filters.dateFrom}
                  onChange={(e) => setFilters((p) => ({ ...p, dateFrom: e.target.value }))}
                />
                <input
                  type="date"
                  className="input !py-1 text-xs"
                  value={filters.dateTo}
                  onChange={(e) => setFilters((p) => ({ ...p, dateTo: e.target.value }))}
                />
              </div>
            )}
          </div>

          {/* Map layers */}
          <div className="space-y-2 border-t border-ink-700 pt-3">
            <p className="label flex items-center gap-1.5"><Layers size={12} /> Layers</p>
            <label className="flex cursor-pointer items-center justify-between rounded-lg border border-ink-600 bg-ink-800/70 px-3 py-2 text-xs">
              <span className="text-stone-200">Show Heatmap</span>
              <input
                type="checkbox"
                className="accent-orange-500"
                checked={showHeatmap}
                onChange={(e) => setShowHeatmap(e.target.checked)}
              />
            </label>
            {showHeatmap && (
              <p className="text-[11px] text-stone-400">
                Displays recorded incident density (higher concentration in red). Historical records only; not predictive.
              </p>
            )}
            <label className="flex cursor-pointer items-center justify-between rounded-lg border border-ink-600 bg-ink-800/70 px-3 py-2 text-xs">
              <span className="text-stone-200">Show Related Incidents</span>
              <input
                type="checkbox"
                className="accent-orange-500"
                checked={showRelated}
                onChange={(e) => setShowRelated(e.target.checked)}
              />
            </label>
          </div>
        </aside>

        {/* Center OpenStreetMap */}
        <section className={`card overflow-hidden ${selected ? 'lg:col-span-6' : 'lg:col-span-9'}`}>
          <div className="relative h-[500px] w-full sm:h-[600px]">
            <MapContainer center={DEFAULT_CENTER} zoom={10} className="h-full w-full">
              <MapController points={mapPoints} triggerResize={!!selected} />
              <TileLayer url={OSM_TILE_URL} attribution={OSM_ATTRIBUTION} />

              {showHeatmap && <HeatmapLayer incidents={filtered.incidents} />}

              {showRelated &&
                relatedLinks.lines.map((l) => (
                  <Polyline
                    key={l.key}
                    positions={l.positions}
                    pathOptions={{ color: '#ff7a0d', weight: 2.5, dashArray: '6 6', opacity: 0.85 }}
                  >
                    <Popup>
                      <div className="text-xs">
                        <strong>Shared Villain Connection</strong>
                        <p>Linked via: {l.sharedVillain}</p>
                      </div>
                    </Popup>
                  </Polyline>
                ))}

              {!showHeatmap && (
                <MarkerClusterGroup chunkedLoading>
                  {filtered.villains.map((v) => (
                    <Marker
                      key={`v-${v.id}`}
                      position={[Number(v.latitude), Number(v.longitude)]}
                      icon={getVillainIcon(v.threat_level, selected?.kind === 'villain' && selected.record.id === v.id)}
                      eventHandlers={{ click: () => setSelected({ kind: 'villain', record: v }) }}
                    >
                      <Popup>
                        <div className="min-w-[170px] space-y-1 text-xs">
                          <p className="font-bold text-stone-900">{v.name}</p>
                          <p>Threat: <strong>{v.threat_level}</strong> · {v.status}</p>
                          <p className="text-stone-600">{v.last_known_location || 'Location not specified'}</p>
                          <Link to={`/villains/${v.id}`} className="inline-block font-semibold text-orange-600 underline">
                            View Villain Profile
                          </Link>
                        </div>
                      </Popup>
                    </Marker>
                  ))}

                  {filtered.incidents.map((inc) => (
                    <Marker
                      key={`i-${inc.id}`}
                      position={[Number(inc.latitude), Number(inc.longitude)]}
                      icon={getIncidentIcon(
                        relatedLinks.linkedIds.has(inc.id),
                        selected?.kind === 'incident' && selected.record.id === inc.id
                      )}
                      eventHandlers={{ click: () => setSelected({ kind: 'incident', record: inc }) }}
                    >
                      <Popup>
                        <div className="min-w-[180px] space-y-1 text-xs">
                          <p className="font-bold text-stone-900">{inc.title}</p>
                          <p className="text-stone-600">{inc.location || 'Location not specified'}</p>
                          <p>{inc.villain_count} linked villain(s)</p>
                          <Link to={`/incidents?incident=${inc.id}`} className="inline-block font-semibold text-orange-600 underline">
                            View Incident
                          </Link>
                        </div>
                      </Popup>
                    </Marker>
                  ))}

                  {filtered.reports.map((rep) => (
                    <Marker
                      key={`r-${rep.id}`}
                      position={[Number(rep.latitude), Number(rep.longitude)]}
                      icon={getReportIcon(rep.type, selected?.kind === 'report' && selected.record.id === rep.id)}
                      eventHandlers={{ click: () => setSelected({ kind: 'report', record: rep }) }}
                    >
                      <Popup>
                        <div className="min-w-[170px] space-y-1 text-xs">
                          <p className="font-bold text-stone-900">{rep.type}: {rep.villain_name}</p>
                          <p className="text-stone-600">{rep.location || 'Location not specified'}</p>
                          <Link to={`/villains/${rep.villain_id}`} className="inline-block font-semibold text-orange-600 underline">
                            Open associated villain profile
                          </Link>
                        </div>
                      </Popup>
                    </Marker>
                  ))}
                </MarkerClusterGroup>
              )}
            </MapContainer>

            {mapPoints.length === 0 && (
              <div className="pointer-events-none absolute inset-x-4 top-4 z-[400] flex justify-center">
                <div className="pointer-events-auto rounded-lg border border-flame-500/30 bg-ink-900/95 px-4 py-2 text-xs text-stone-300 shadow-lg">
                  No mapped records match the current filters.{' '}
                  {totalUnmapped > 0 && (
                    <button type="button" onClick={() => setUnmappedOpen(true)} className="font-semibold text-flame-400 underline">
                      Add coordinates to existing records
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Map Legend */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-ink-700 bg-ink-900/90 px-4 py-2.5 text-xs text-stone-400">
            <span className="font-semibold text-stone-300">Legend:</span>
            {LEVELS.map((l) => (
              <span key={l} className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full border-2" style={{ borderColor: LEVEL_COLOR[l], background: '#120f0c' }} />
                {l} Villain
              </span>
            ))}
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rotate-45 rounded-[2px] border-2 border-gold-400 bg-ink-800" />
              Incident
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full border-2 border-sky-400 bg-ink-950" />
              Sighting
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full border-2 border-violet-400 bg-ink-950" />
              Eyewitness
            </span>
          </div>
        </section>

        {/* Right Marker Detail Panel */}
        {selected && (
          <aside className="card flex flex-col justify-between p-4 lg:col-span-3 animate-fadeUp">
            <MarkerDetailPanel selected={selected} onClose={() => setSelected(null)} />
          </aside>
        )}
      </div>

      {/* Unmapped Records Drawer */}
      <Drawer open={unmappedOpen} onClose={() => setUnmappedOpen(false)} title="Records Without Coordinates">
        <UnmappedRecordsPanel
          unmapped={data.unmapped}
          onPick={(kind, record) => setAssignTarget({ kind, record })}
          onAutoLocated={load}
        />
      </Drawer>

      {/* Assign Coordinates Modal for Unmapped Records */}
      {assignTarget && (
        <AssignCoordinatesModal
          target={assignTarget}
          onClose={() => setAssignTarget(null)}
          onSaved={() => {
            setAssignTarget(null);
            load();
          }}
        />
      )}
    </div>
  );
}

function StatChip({ label, value, icon, highlight = false }) {
  return (
    <div className={`card flex items-center justify-between p-3 ${highlight ? 'border-red-500/30' : ''}`}>
      <div>
        <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-400">{label}</p>
        <p className={`font-display text-xl font-bold ${highlight ? 'text-red-400' : 'text-stone-100'}`}>{value}</p>
      </div>
      {icon}
    </div>
  );
}

function FilterPill({ active, onClick, label }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-full border px-2.5 py-1 text-xs font-semibold transition ${
        active
          ? 'border-flame-500 bg-flame-500/15 text-flame-300'
          : 'border-ink-600 text-stone-400 hover:border-flame-500/50'
      }`}
    >
      {label}
    </button>
  );
}

function MarkerDetailPanel({ selected, onClose }) {
  const { kind, record } = selected;

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-2 border-b border-ink-700 pb-3">
        <div>
          <p className="eyebrow">
            {kind === 'villain' ? 'Villain intelligence' : kind === 'incident' ? 'Field incident' : `${record.type} report`}
          </p>
          <h3 className="font-display text-lg font-bold text-gold-400">
            {kind === 'villain' ? record.name : kind === 'incident' ? record.title : record.villain_name}
          </h3>
        </div>
        <button type="button" onClick={onClose} className="text-stone-400 hover:text-flame-400" aria-label="Close detail">
          <X size={18} />
        </button>
      </div>

      {kind === 'villain' && (
        <div className="space-y-3 text-sm">
          <VillainImage villain={record} className="mx-auto w-36" />
          {record.aliases?.length > 0 && (
            <p className="text-center text-xs italic text-stone-400">aka {record.aliases.join(' · ')}</p>
          )}
          <div className="flex flex-wrap gap-2">
            <ThreatBadge level={record.threat_level} />
            <StatusBadge status={record.status} />
          </div>
          <div className="space-y-1.5 text-xs text-stone-300">
            <p className="flex items-center gap-1.5">
              <MapPin size={13} className="text-flame-500" />
              <span>{record.last_known_location || 'Location not specified'}</span>
            </p>
            <p className="text-stone-400">
              Accuracy: <span className="capitalize text-stone-200">{record.location_accuracy || 'approximate'}</span>
            </p>
          </div>
          {record.threat_reason && (
            <div className="rounded-lg border border-ink-700 bg-ink-800/70 p-2.5 text-xs text-stone-300">
              <p className="mb-1 font-semibold uppercase tracking-wider text-flame-400">Threat reason</p>
              {record.threat_reason}
            </div>
          )}
          <Link to={`/villains/${record.id}`} className="btn-primary w-full text-xs">
            View Villain Profile <ExternalLink size={13} />
          </Link>
        </div>
      )}

      {kind === 'incident' && (
        <div className="space-y-3 text-sm">
          <div className="space-y-1.5 text-xs text-stone-300">
            <p className="flex items-center gap-1.5">
              <MapPin size={13} className="text-flame-500" />
              <span>{record.location || 'Location not specified'}</span>
            </p>
            <p className="flex items-center gap-1.5">
              <Calendar size={13} className="text-flame-500" />
              <span>{fmtDateTime(record.occurred_at)}</span>
            </p>
            <p className="text-stone-400">
              Accuracy: <span className="capitalize text-stone-200">{record.location_accuracy || 'approximate'}</span>
            </p>
          </div>
          {record.description && (
            <p className="rounded-lg border border-ink-700 bg-ink-800/70 p-2.5 text-xs text-stone-300">{record.description}</p>
          )}
          <div>
            <p className="label flex items-center gap-1"><Link2 size={11} /> Linked villains ({record.villain_count})</p>
            {record.linked_villains?.length > 0 ? (
              <ul className="space-y-1.5">
                {record.linked_villains.map((lv) => (
                  <li key={lv.id}>
                    <Link
                      to={`/villains/${lv.id}`}
                      className="flex items-center justify-between rounded-md border border-ink-700 bg-ink-800 px-2.5 py-1.5 text-xs text-stone-200 hover:border-flame-500/50"
                    >
                      <span>{lv.name}</span>
                      <ThreatBadge level={lv.threat_level} pulse={false} />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-stone-500">No villains linked.</p>
            )}
          </div>
          <Link to={`/incidents?incident=${record.id}`} className="btn-primary w-full text-xs">
            View Incident <ExternalLink size={13} />
          </Link>
        </div>
      )}

      {kind === 'report' && (
        <div className="space-y-3 text-sm">
          <div className="flex items-center gap-2">
            <span className={`rounded-md px-2 py-0.5 text-xs font-semibold ${record.type === 'Sighting' ? 'bg-sky-500/15 text-sky-300' : 'bg-violet-500/15 text-violet-300'}`}>
              {record.type}
            </span>
            <ThreatBadge level={record.villain_threat_level} pulse={false} />
          </div>
          <div className="space-y-1.5 text-xs text-stone-300">
            <p className="flex items-center gap-1.5">
              <MapPin size={13} className="text-flame-500" />
              <span>{record.location || 'Location not specified'}</span>
            </p>
            <p className="flex items-center gap-1.5">
              <Calendar size={13} className="text-flame-500" />
              <span>{fmtDateTime(record.reported_at)}</span>
            </p>
            <p className="text-stone-400">
              Accuracy: <span className="capitalize text-stone-200">{record.location_accuracy || 'approximate'}</span>
            </p>
          </div>
          <p className="rounded-lg border border-ink-700 bg-ink-800/70 p-2.5 text-xs text-stone-300">{record.description}</p>
          <Link to={`/villains/${record.villain_id}`} className="btn-primary w-full text-xs">
            Open associated villain profile <ExternalLink size={13} />
          </Link>
        </div>
      )}
    </div>
  );
}

function UnmappedRecordsPanel({ unmapped, onPick, onAutoLocated }) {
  const [autoBusy, setAutoBusy] = useState(false);
  const total = (unmapped.villains?.length || 0) + (unmapped.incidents?.length || 0) + (unmapped.reports?.length || 0);
  if (total === 0) {
    return (
      <p className="rounded-lg border border-ink-700 bg-ink-800/60 p-4 text-sm text-stone-300">
        All database records currently have geographical coordinates.
      </p>
    );
  }

  const runAutoLocate = async () => {
    setAutoBusy(true);
    try {
      const res = await MapAPI.geocodeUnmapped();
      toast.success(`Auto-located ${res.updated} of ${res.attempted} record(s)`);
      onAutoLocated?.();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setAutoBusy(false);
    }
  };

  return (
    <div className="space-y-5 text-sm">
      <div className="space-y-2 rounded-lg border border-ink-700 bg-ink-800/60 p-3">
        <p className="text-xs text-stone-400">
          New and edited records are automatically located from their text location. For older records, you can auto-locate them below or pin each one manually.
        </p>
        <button type="button" onClick={runAutoLocate} disabled={autoBusy} className="btn-primary w-full !py-1.5 text-xs">
          {autoBusy && <Spinner />} Auto-Locate Unmapped Records
        </button>
      </div>

      {unmapped.villains?.length > 0 && (
        <div className="space-y-2">
          <p className="label">Villains ({unmapped.villains.length})</p>
          {unmapped.villains.map((v) => (
            <div key={v.id} className="flex items-center justify-between gap-2 rounded-lg border border-ink-700 bg-ink-800 p-2.5">
              <div className="min-w-0">
                <Link to={`/villains/${v.id}`} className="block truncate font-semibold text-stone-100 hover:text-flame-300">
                  {v.name}
                </Link>
                <p className="truncate text-xs text-stone-400">{v.last_known_location || 'No text location'}</p>
              </div>
              <button type="button" onClick={() => onPick('villain', v)} className="btn-ghost shrink-0 !px-2.5 !py-1 text-xs">
                <MapPin size={12} /> Add coordinates
              </button>
            </div>
          ))}
        </div>
      )}

      {unmapped.incidents?.length > 0 && (
        <div className="space-y-2">
          <p className="label">Incidents ({unmapped.incidents.length})</p>
          {unmapped.incidents.map((i) => (
            <div key={i.id} className="flex items-center justify-between gap-2 rounded-lg border border-ink-700 bg-ink-800 p-2.5">
              <div className="min-w-0">
                <Link to={`/incidents?incident=${i.id}`} className="block truncate font-semibold text-stone-100 hover:text-flame-300">
                  {i.title}
                </Link>
                <p className="truncate text-xs text-stone-400">{i.location || 'No text location'} · {fmtDate(i.occurred_at)}</p>
              </div>
              <button type="button" onClick={() => onPick('incident', i)} className="btn-ghost shrink-0 !px-2.5 !py-1 text-xs">
                <MapPin size={12} /> Add coordinates
              </button>
            </div>
          ))}
        </div>
      )}

      {unmapped.reports?.length > 0 && (
        <div className="space-y-2">
          <p className="label">Reports ({unmapped.reports.length})</p>
          {unmapped.reports.map((r) => (
            <div key={r.id} className="flex items-center justify-between gap-2 rounded-lg border border-ink-700 bg-ink-800 p-2.5">
              <div className="min-w-0">
                <Link to={`/villains/${r.villain_id}`} className="block truncate font-semibold text-stone-100 hover:text-flame-300">
                  {r.type}: {r.villain_name}
                </Link>
                <p className="truncate text-xs text-stone-400">{r.location || 'No text location'} · {fmtDate(r.reported_at)}</p>
              </div>
              <button type="button" onClick={() => onPick('report', r)} className="btn-ghost shrink-0 !px-2.5 !py-1 text-xs">
                <MapPin size={12} /> Add coordinates
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function AssignCoordinatesModal({ target, onClose, onSaved }) {
  const { kind, record } = target;
  const [coords, setCoords] = useState(null);
  const [busy, setBusy] = useState(false);

  const title = kind === 'villain' ? record.name : kind === 'incident' ? record.title : `${record.type}: ${record.villain_name}`;
  const textLoc = kind === 'villain' ? record.last_known_location : record.location;

  const save = async (e) => {
    e.preventDefault();
    if (!coords) return toast.error('Select a location on the map first');
    setBusy(true);
    try {
      const payload = {
        latitude: coords.latitude,
        longitude: coords.longitude,
        location_accuracy: coords.location_accuracy,
        location_source: coords.location_source,
      };
      if (kind === 'villain') await VillainAPI.update(record.id, payload);
      else if (kind === 'incident') await IncidentAPI.update(record.id, payload);
      else await ReportAPI.update(record.id, payload);
      toast.success('Coordinates saved');
      onSaved();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open onClose={onClose} title={`Map coordinates · ${title}`}>
      <form onSubmit={save} className="space-y-4">
        <p className="text-xs text-stone-400">
          Text location: <span className="text-stone-200">{textLoc || 'None recorded'}</span>
        </p>
        <LocationPicker value={coords} onChange={setCoords} disabled={busy} />
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn-primary" disabled={busy || !coords}>
            {busy && <Spinner />} Save coordinates
          </button>
        </div>
      </form>
    </Modal>
  );
}
