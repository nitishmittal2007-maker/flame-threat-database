import { useCallback, useEffect, useState } from 'react';
import { UserPlus, Shield } from 'lucide-react';
import toast from 'react-hot-toast';
import { AuthAPI, errMsg } from '../services/api';
import { fmtDate } from '../lib/constants';
import { ErrorState, Field, Modal, PageHeader, Skeleton, Spinner } from '../components/ui';

export default function Admin() {
  const [users, setUsers] = useState(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);
  const load = useCallback(() => { setError(''); AuthAPI.users().then(setUsers).catch((e) => setError(errMsg(e))); }, []);
  useEffect(load, [load]);

  return (
    <>
      <PageHeader eyebrow="Administration" title="Team Access" subtitle="Create analyst and administrator accounts"
        actions={<button className="btn-primary" onClick={() => setOpen(true)}><UserPlus size={16} /> Add user</button>} />
      {error ? <ErrorState message={error} onRetry={load} /> : !users ? <Skeleton className="h-48" /> : (
        <div className="card overflow-x-auto animate-fadeUp">
          <table className="w-full min-w-[520px] text-left text-sm">
            <thead className="border-b border-ink-700 text-xs uppercase tracking-wider text-flame-400">
              <tr><th className="px-4 py-3">Name</th><th className="px-4 py-3">Email</th><th className="px-4 py-3">Role</th><th className="px-4 py-3">Joined</th></tr></thead>
            <tbody className="divide-y divide-ink-700">{users.map((u) => (
              <tr key={u.id} className="hover:bg-ink-800/60">
                <td className="px-4 py-3 font-medium text-stone-100">{u.name}</td>
                <td className="px-4 py-3 text-stone-400">{u.email}</td>
                <td className="px-4 py-3"><span className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs capitalize ${u.role === 'administrator' ? 'bg-flame-500/15 text-flame-300' : 'bg-ink-700 text-stone-300'}`}>{u.role === 'administrator' && <Shield size={11} />}{u.role}</span></td>
                <td className="px-4 py-3 text-stone-500">{fmtDate(u.created_at)}</td>
              </tr>))}</tbody>
          </table>
        </div>)}
      <UserModal open={open} onClose={() => setOpen(false)} onDone={() => { setOpen(false); load(); }} />
    </>
  );
}

function UserModal({ open, onClose, onDone }) {
  const [f, setF] = useState({ name: '', email: '', password: '', role: 'analyst' });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) { setF({ name: '', email: '', password: '', role: 'analyst' }); setErrors({}); } }, [open]);
  const set = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    const er = {};
    if (!f.name.trim()) er.name = 'Name is required';
    if (!/^\S+@\S+\.\S+$/.test(f.email)) er.email = 'Enter a valid email';
    if (f.password.length < 8) er.password = 'At least 8 characters';
    setErrors(er);
    if (Object.keys(er).length) return;
    setBusy(true);
    try { await AuthAPI.register({ ...f, name: f.name.trim() }); toast.success('Account created'); onDone(); }
    catch (e2) { toast.error(errMsg(e2)); } finally { setBusy(false); }
  };
  return (
    <Modal open={open} onClose={onClose} title="Add team member">
      <form onSubmit={submit} className="space-y-4">
        <Field label="Name" error={errors.name}><input className="input" value={f.name} onChange={set('name')} autoFocus /></Field>
        <Field label="Email" error={errors.email}><input type="email" className="input" value={f.email} onChange={set('email')} /></Field>
        <Field label="Temporary password" error={errors.password}><input type="password" className="input" value={f.password} onChange={set('password')} autoComplete="new-password" /></Field>
        <Field label="Role"><select className="input" value={f.role} onChange={set('role')}><option value="analyst">Analyst</option><option value="administrator">Administrator</option></select></Field>
        <div className="flex justify-end gap-2"><button type="button" className="btn-ghost" onClick={onClose}>Cancel</button><button className="btn-primary" disabled={busy}>{busy && <Spinner />}Create account</button></div>
      </form>
    </Modal>
  );
}
