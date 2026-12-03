import { useCallback, useEffect, useRef, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { Mail, Lock, Eye, EyeOff, ShieldCheck, Search, Link2, ArrowLeft } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import { errMsg } from '../services/api';
import FlameLogo from '../components/FlameLogo';
import { Spinner } from '../components/ui';

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim();

export default function Login() {
  const { user, login, loginWithGoogle, linkGoogleAccount } = useAuth();
  const nav = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // Google Sign-In & one-time linking state
  const [googleBusy, setGoogleBusy] = useState(false);
  const [googleReady, setGoogleReady] = useState(false);
  const [linking, setLinking] = useState(null); // { credential, email }
  const [linkPassword, setLinkPassword] = useState('');
  const [showLinkPwd, setShowLinkPwd] = useState(false);
  const googleBtnRef = useRef(null);

  const handleGoogleCredential = useCallback(async (response) => {
    const credential = response?.credential;
    if (!credential) {
      setError('Google authentication did not return a valid credential');
      return;
    }
    setError('');
    setGoogleBusy(true);
    try {
      const result = await loginWithGoogle(credential);
      if (result?.requiresLinking) {
        setLinking({ credential, email: result.email });
        setLinkPassword('');
        return;
      }
      toast.success('Administrator clearance granted');
      nav('/');
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setGoogleBusy(false);
    }
  }, [loginWithGoogle, nav]);

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID || linking || user) return;

    let cancelled = false;
    const initGoogleButton = () => {
      if (cancelled || !window.google?.accounts?.id || !googleBtnRef.current) return false;

      window.google.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: handleGoogleCredential,
        auto_select: false,
      });

      googleBtnRef.current.innerHTML = '';
      window.google.accounts.id.renderButton(googleBtnRef.current, {
        type: 'standard',
        theme: 'filled_black',
        size: 'large',
        text: 'continue_with',
        shape: 'rectangular',
        width: googleBtnRef.current.offsetWidth || 320,
      });
      setGoogleReady(true);
      return true;
    };

    if (!initGoogleButton()) {
      const timer = setInterval(() => {
        if (initGoogleButton()) clearInterval(timer);
      }, 150);
      return () => {
        cancelled = true;
        clearInterval(timer);
      };
    }

    return () => {
      cancelled = true;
    };
  }, [handleGoogleCredential, linking, user]);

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

  const submitLink = async (e) => {
    e.preventDefault();
    setError('');
    if (!linkPassword) return setError('Enter your existing application password to link Google');
    setGoogleBusy(true);
    try {
      await linkGoogleAccount(linking.credential, linkPassword);
      toast.success('Google account linked. Clearance granted');
      nav('/');
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setGoogleBusy(false);
    }
  };

  const cancelLinking = () => {
    setLinking(null);
    setLinkPassword('');
    setError('');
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
        {linking ? (
          <form onSubmit={submitLink} className="card w-full max-w-sm space-y-5 p-8 animate-fadeUp">
            <div className="text-center">
              <div className="mb-3 flex justify-center lg:hidden"><FlameLogo size={52} /></div>
              <p className="eyebrow">One-time verification</p>
              <h2 className="font-display text-2xl font-bold text-gold-400">Link Google Account</h2>
              <p className="mt-2 text-xs text-stone-400">
                Confirm your Flame password once to link <span className="font-medium text-stone-200">{linking.email}</span> for future Google Sign-In.
              </p>
            </div>
            {error && <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-300" role="alert">{error}</div>}
            <div>
              <label className="label">Application password</label>
              <div className="relative">
                <Lock size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-500" />
                <input
                  type={showLinkPwd ? 'text' : 'password'}
                  className="input !px-9"
                  value={linkPassword}
                  onChange={(e) => setLinkPassword(e.target.value)}
                  placeholder="••••••••"
                  autoComplete="current-password"
                  autoFocus
                />
                <button
                  type="button"
                  onClick={() => setShowLinkPwd((s) => !s)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-500 hover:text-flame-400"
                  aria-label="Toggle password"
                >
                  {showLinkPwd ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>
            <button className="btn-primary w-full" disabled={googleBusy}>
              {googleBusy && <Spinner />} Verify &amp; link Google account
            </button>
            <button type="button" onClick={cancelLinking} disabled={googleBusy} className="btn-ghost w-full">
              <ArrowLeft size={15} /> Back to sign in
            </button>
          </form>
        ) : (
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
            <button className="btn-primary w-full" disabled={busy || googleBusy}>{busy && <Spinner />} Access database</button>

            <div className="relative flex items-center py-1">
              <div className="flex-grow border-t border-ink-700" />
              <span className="mx-3 text-[11px] font-semibold uppercase tracking-widest text-stone-500">OR</span>
              <div className="flex-grow border-t border-ink-700" />
            </div>

            <div className="space-y-2">
              {GOOGLE_CLIENT_ID ? (
                <div className="relative">
                  <div
                    ref={googleBtnRef}
                    className={`flex min-h-[42px] w-full items-center justify-center overflow-hidden rounded-lg ${googleBusy ? 'pointer-events-none opacity-50' : ''}`}
                  />
                  {!googleReady && (
                    <div className="flex h-[42px] items-center justify-center gap-2 rounded-lg border border-ink-600 bg-ink-800 text-xs text-stone-400">
                      <Spinner /> Loading Google Sign-In...
                    </div>
                  )}
                  {googleBusy && (
                    <div className="mt-2 flex items-center justify-center gap-2 text-xs text-flame-300">
                      <Spinner /> Verifying administrator clearance...
                    </div>
                  )}
                </div>
              ) : (
                <p className="rounded-lg border border-ink-700 bg-ink-800/60 px-3 py-2 text-center text-xs text-stone-400">
                  Google Sign-In is not configured. Set <code className="text-flame-300">VITE_GOOGLE_CLIENT_ID</code>.
                </p>
              )}
              <p className="text-center text-[11px] text-stone-400">
                Google Sign-In is restricted to authorized administrators.
              </p>
            </div>

            <p className="text-center text-xs text-stone-500">Accounts are created by an administrator.</p>
          </form>
        )}
      </div>
    </div>
  );
}
