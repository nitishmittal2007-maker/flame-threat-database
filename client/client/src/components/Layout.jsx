import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { LayoutDashboard, Skull, Siren, Network, Map as MapIcon, Users, LogOut, Menu, X, Shield } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import FlameLogo from './FlameLogo';

const links = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/villains', label: 'Villains', icon: Skull },
  { to: '/incidents', label: 'Incidents', icon: Siren },
  { to: '/network', label: 'Link Analysis', icon: Network },
  { to: '/map', label: 'Threat Map', icon: MapIcon },
];

export default function Layout() {
  const { user, logout, isAdmin } = useAuth();
  const [open, setOpen] = useState(false);
  const nav = useNavigate();
  const items = isAdmin ? [...links, { to: '/admin', label: 'Team Access', icon: Users }] : links;

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-3 px-5 py-6">
        <FlameLogo />
        <div className="leading-tight">
          <p className="font-display text-base font-bold text-gold-400">FLAME</p>
          <p className="text-[10px] uppercase tracking-[.25em] text-flame-500">Threat Database</p>
        </div>
      </div>
      <nav className="flex-1 space-y-1 px-3">
        {items.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            onClick={() => setOpen(false)}
            className={({ isActive }) =>
              `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                isActive ? 'bg-flame-500/15 text-flame-300 shadow-[inset_3px_0_0_#ff7a0d]' : 'text-stone-400 hover:bg-ink-800 hover:text-stone-100'
              }`
            }
          >
            <Icon size={18} /> {label}
          </NavLink>
        ))}
      </nav>
      <div className="m-3 rounded-xl border border-ink-600 bg-ink-800/70 p-3">
        <div className="mb-2 flex items-center gap-2">
          {user?.avatar_url ? (
            <img
              src={user.avatar_url}
              alt={user.name}
              referrerPolicy="no-referrer"
              className="h-8 w-8 rounded-full border border-flame-500/30 object-cover"
            />
          ) : (
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-flame-500/20 text-sm font-bold text-flame-300">
              {user?.name?.[0]?.toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-stone-100">{user?.name}</p>
            <p className="flex items-center gap-1 text-xs capitalize text-flame-400"><Shield size={11} /> {user?.role}</p>
          </div>
        </div>
        <button
          className="btn-ghost w-full !py-1.5"
          onClick={() => { logout(); nav('/login'); }}
        >
          <LogOut size={15} /> Sign out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[radial-gradient(ellipse_at_top_right,rgba(255,122,13,.10),transparent_55%)]">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-flame-500/15 bg-ink-900/95 lg:block">{sidebar}</aside>

      {/* Mobile top bar */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-flame-500/15 bg-ink-900/95 px-4 py-3 backdrop-blur lg:hidden">
        <div className="flex items-center gap-2"><FlameLogo size={30} /><span className="font-display font-bold text-gold-400">FLAME</span></div>
        <button onClick={() => setOpen(true)} aria-label="Menu" className="text-stone-300"><Menu /></button>
      </header>
      {open && (
        <div className="fixed inset-0 z-50 bg-black/70 lg:hidden" onClick={() => setOpen(false)}>
          <aside className="h-full w-64 bg-ink-900 animate-slideIn" onClick={(e) => e.stopPropagation()}>
            <button className="absolute right-3 top-3 text-stone-400" onClick={() => setOpen(false)}><X size={20} /></button>
            {sidebar}
          </aside>
        </div>
      )}

      <main className="px-4 py-6 sm:px-8 lg:ml-64 lg:py-8">
        <div className="mx-auto max-w-6xl"><Outlet /></div>
      </main>
    </div>
  );
}
