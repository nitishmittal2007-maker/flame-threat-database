import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { Mail, Lock, Eye, EyeOff, ShieldCheck, Search, Link2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import { errMsg } from '../services/api';
import FlameLogo from '../components/FlameLogo';
import { Spinner } from '../components/ui';

export default function Login() {
  const { user, login } = useAuth();
  const nav = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to="/" replace />;

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (!email.trim() || !password) return setError('Enter your email and password');
    setBusy(true);
    try {
      await login(email.trim(), password);
      toast.success('Clearance granted');
      nav('/');
    } catch (err) {
      setError(errMsg(err));
    } finally { setBusy(false); }
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      {/* Brand side */}
      <div className="relative hidden flex-col justify-between overflow-hidden bg-ink-900 p-12 lg:flex">
        <div className="pointer-events-none absolute -bottom-40 -left-40 h-[32rem] w-[32rem] rounded-full bg-flame-500/20 blur-3xl" />
        <div className="relative flex items-center gap-3"><FlameLogo size={48} /><span className="font-display text-xl font-bold text-gold-400">FLAME</span></div>
        <div className="relative max-w-md">
          <p className="eyebrow mb-3">Villain Intelligence &amp; Threat Analysis</p>
          <h1 className="font-display text-4xl font-bold leading-tight text-stone-100">Every villain leaves a <span className="text-flame-400">trail.</span></h1>
          <p className="mt-4 text-stone-400">One trusted source of truth for the Fantastic Four: profiles, sightings, classified threats and the links between incidents.</p>
          <ul className="mt-8 space-y-3 text-sm text-stone-300">
            <li className="flex items-center gap-3"><ShieldCheck className="text-flame-400" size={18} /> Role-based secure access</li>
            <li className="flex items-center gap-3"><Search className="text-flame-400" size={18} /> Instant search by name, ability or location</li>
            <li className="flex items-center gap-3"><Link2 className="text-flame-400" size={18} /> Connections between villains and incidents</li>
          </ul>
        </div>
        <p className="relative text-xs text-stone-500">DEV OR DIE · Team CodeNeurons</p>
      </div>

      {/* Form side */}
      <div className="flex items-center justify-center px-6 py-12">
        <form onSubmit={submit} className="card w-full max-w-sm space-y-5 p-8 animate-fadeUp">
          <div className="text-center">
            <div className="mb-3 flex justify-center lg:hidden"><FlameLogo size={52} /></div>
            <p className="eyebrow">Restricted access</p>
            <h2 className="font-display text-2xl font-bold text-gold-400">Sign in</h2>
          </div>
          {error && <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-300" role="alert">{error}</div>}
          <div>
            <label className="label">Email</label>
            <div className="relative"><Mail size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-500" />
              <input type="email" className="input !pl-9" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="analyst@example.com" autoComplete="username" autoFocus /></div>
          </div>
          <div>
            <label className="label">Password</label>
            <div className="relative"><Lock size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-500" />
              <input type={show ? 'text' : 'password'} className="input !px-9" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" autoComplete="current-password" />
              <button type="button" onClick={() => setShow((s) => !s)} className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-500 hover:text-flame-400" aria-label="Toggle password">
                {show ? <EyeOff size={16} /> : <Eye size={16} />}</button></div>
          </div>
          <button className="btn-primary w-full" disabled={busy}>{busy && <Spinner />} Access database</button>
          <p className="text-center text-xs text-stone-500">Accounts are created by an administrator.</p>
        </form>
      </div>
    </div>
  );
}
