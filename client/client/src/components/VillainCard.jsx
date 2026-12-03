import { Link } from 'react-router-dom';
import { MapPin, Zap } from 'lucide-react';
import { ThreatBadge, StatusBadge, Chip } from './ui';
import { LEVEL_COLOR } from '../lib/constants';

export default function VillainCard({ v, index = 0 }) {
  return (
    <Link
      to={`/villains/${v.id}`}
      style={{ animationDelay: `${Math.min(index, 12) * 40}ms`, borderTopColor: LEVEL_COLOR[v.threat_level] }}
      className="card card-hover group block border-t-2 p-4 animate-fadeUp"
    >
      <div className="mb-3 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="truncate font-display text-lg font-bold text-stone-100 group-hover:text-flame-300">{v.name}</h3>
          {v.aliases?.length > 0 && <p className="truncate text-xs italic text-stone-500">aka {v.aliases.join(', ')}</p>}
        </div>
        <ThreatBadge level={v.threat_level} />
      </div>
      <div className="mb-3 flex flex-wrap gap-1.5">
        {v.abilities?.slice(0, 3).map((a) => <Chip key={a}><Zap size={10} className="mr-1 inline text-flame-400" />{a}</Chip>)}
        {v.abilities?.length > 3 && <Chip>+{v.abilities.length - 3}</Chip>}
      </div>
      <div className="flex items-center justify-between text-xs text-stone-400">
        <span className="flex items-center gap-1"><MapPin size={12} className="text-flame-500" />{v.last_known_location || 'Location unknown'}</span>
        <StatusBadge status={v.status} />
      </div>
    </Link>
  );
}
