import { useEffect, useState } from 'react';
import { Search, UserPlus } from 'lucide-react';
import { useApi } from '../../lib/hooks';
import { patch, del, post } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { formatDate } from '../../lib/format';
import { Loader, ErrorBox } from '../../components/ui';
import { ConfirmButton, PageTitle, Badge, Pager, Modal, Field, useToast } from '../../components/admin/ui';

export default function UsersPage() {
  const toast = useToast();
  const { user: me } = useAuth();
  const [term, setTerm] = useState('');
  const [q, setQ] = useState('');
  const [role, setRole] = useState('');
  const [page, setPage] = useState(1);
  const [adding, setAdding] = useState(false);
  const [resetFor, setResetFor] = useState(null);
  const [premiumFor, setPremiumFor] = useState(null);
  const [plan, setPlan] = useState('');

  useEffect(() => {
    const t = setTimeout(() => {
      setQ(term.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [term]);

  const { data, error, loading, reload } = useApi(
    `/admin/users?q=${encodeURIComponent(q)}&role=${role}&plan=${plan}&page=${page}&limit=20`
  );

  const act = async (fn, okText) => {
    try {
      await fn();
      toast(okText);
      reload();
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  const actions = (u) =>
    u.id !== me.id ? (
      <>
        <button
          onClick={() => act(() => patch(`/admin/users/${u.id}`, { role: u.role === 'admin' ? 'user' : 'admin' }), 'Role changed')}
          className="min-h-[36px] rounded-lg px-2 py-1 text-xs font-bold text-nurse-700 hover:bg-nurse-50"
        >
          {u.role === 'admin' ? 'Remove admin' : 'Make admin'}
        </button>
        <button
          onClick={() =>
            act(() => patch(`/admin/users/${u.id}`, { isBlocked: !u.isBlocked }), u.isBlocked ? 'User unblocked' : 'User blocked')
          }
          className="min-h-[36px] rounded-lg px-2 py-1 text-xs font-bold text-amber-700 hover:bg-amber-50"
        >
          {u.isBlocked ? 'Unblock' : 'Block'}
        </button>
        {u.role !== 'admin' && (
          <button
            onClick={() => setPremiumFor(u)}
            className="min-h-[36px] rounded-lg px-2 py-1 text-xs font-bold text-amber-700 hover:bg-amber-50"
          >
            Premium
          </button>
        )}
        {u.hasActiveDevice && (
          <button
            onClick={() => act(() => post(`/admin/users/${u.id}/reset-device`, {}), 'Device access reset; student must log in again')}
            className="min-h-[36px] rounded-lg px-2 py-1 text-xs font-bold text-rose-700 hover:bg-rose-50"
          >
            Reset device
          </button>
        )}
        <button
          onClick={() => setResetFor(u)}
          className="min-h-[36px] rounded-lg px-2 py-1 text-xs font-bold text-slate-600 hover:bg-slate-100"
        >
          Password
        </button>
        <ConfirmButton onConfirm={() => act(() => del(`/admin/users/${u.id}`), 'User deleted')} />
      </>
    ) : (
      <span className="text-xs text-slate-400">This is you</span>
    );

  return (
    <>
      <PageTitle
        title="Users"
        sub="Search students, make someone an admin, block or remove accounts."
        action={
          <button onClick={() => setAdding(true)} className="btn-primary">
            <UserPlus className="h-4 w-4" /> Add user
          </button>
        }
      />
      <div className="mb-3 flex flex-wrap gap-2">
        <div className="relative min-w-[200px] flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input className="input pl-9" placeholder="Search name, email or mobile" value={term} onChange={(e) => setTerm(e.target.value)} />
        </div>
        <select
          className="input w-auto"
          value={role}
          onChange={(e) => {
            setRole(e.target.value);
            setPage(1);
          }}
        >
          <option value="">All roles</option>
          <option value="user">Students</option>
          <option value="admin">Admins</option>
        </select>
        <select
          className="input w-auto"
          value={plan}
          onChange={(e) => {
            setPlan(e.target.value);
            setPage(1);
          }}
        >
          <option value="">All plans</option>
          <option value="premium">Premium</option>
          <option value="free">Free</option>
        </select>
      </div>
      {error && <ErrorBox message={error} onRetry={reload} />}
      {/* Phones: cards */}
      <div className="space-y-2 md:hidden">
        {data?.users.map((u) => (
          <div key={u.id} className="card p-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="truncate font-bold text-slate-900">{u.name}</div>
                <div className="truncate text-xs text-slate-500">{u.email}</div>
                <div className="text-[11px] text-slate-400">
                  {[u.phone, u.state, `Joined ${formatDate(u.createdAt)}`].filter(Boolean).join(' • ')}
                </div>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1">
                {u.role === 'admin' ? <Badge color="amber">Admin</Badge> : <Badge color="blue">Student</Badge>}
                {u.isBlocked && <Badge color="red">Blocked</Badge>}
                {u.hasActiveDevice && <Badge color="green">Device active</Badge>}
                {u.isPremium && u.role !== 'admin' && <Badge color="amber">Premium till {formatDate(u.premiumUntil)}</Badge>}
              </div>
            </div>
            <div className="-mx-1 mt-2 flex flex-wrap items-center gap-1 border-t border-slate-100 pt-2">{actions(u)}</div>
          </div>
        ))}
        {loading && <Loader />}
      </div>

      {/* Tablets and up: table */}
      <div className="card hidden overflow-x-auto md:block">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
            <tr>
              <th className="px-4 py-2.5">Name</th>
              <th className="px-4 py-2.5">Contact</th>
              <th className="px-4 py-2.5">State</th>
              <th className="px-4 py-2.5">Joined</th>
              <th className="px-4 py-2.5">Status</th>
              <th className="px-4 py-2.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {data?.users.map((u) => (
              <tr key={u.id} className="hover:bg-slate-50/60">
                <td className="px-4 py-2.5 font-semibold text-slate-900">{u.name}</td>
                <td className="px-4 py-2.5 text-xs text-slate-600">
                  {u.email}
                  {u.phone && <div className="text-slate-400">{u.phone}</div>}
                </td>
                <td className="px-4 py-2.5 text-xs text-slate-600">{u.state || '—'}</td>
                <td className="px-4 py-2.5 text-xs text-slate-500">{formatDate(u.createdAt)}</td>
                <td className="space-x-1 px-4 py-2.5">
                  {u.role === 'admin' ? <Badge color="amber">Admin</Badge> : <Badge color="blue">Student</Badge>}
                  {u.isBlocked && <Badge color="red">Blocked</Badge>}
                  {u.hasActiveDevice && <Badge color="green">Device active</Badge>}
                  {u.isPremium && u.role !== 'admin' && <Badge color="amber">Premium till {formatDate(u.premiumUntil)}</Badge>}
                </td>
                <td className="whitespace-nowrap px-4 py-2.5 text-right">{actions(u)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {loading && <Loader />}
      </div>
      {data && <Pager page={page} total={data.total} limit={data.limit} onPage={setPage} />}

      {adding && (
        <AddUser
          onClose={() => setAdding(false)}
          onDone={() => {
            setAdding(false);
            reload();
          }}
        />
      )}
      {resetFor && <ResetPassword user={resetFor} onClose={() => setResetFor(null)} />}
      {premiumFor && (
        <GivePremium
          user={premiumFor}
          onClose={() => setPremiumFor(null)}
          onDone={() => {
            setPremiumFor(null);
            reload();
          }}
        />
      )}
    </>
  );
}

function AddUser({ onClose, onDone }) {
  const toast = useToast();
  const [f, setF] = useState({ name: '', email: '', password: '', role: 'user' });
  const [err, setErr] = useState('');
  const save = async (e) => {
    e.preventDefault();
    try {
      await post('/admin/users', f);
      toast('User added');
      onDone();
    } catch (e2) {
      setErr(e2.message);
    }
  };
  return (
    <Modal title="Add user" onClose={onClose}>
      <form onSubmit={save} className="space-y-3">
        {err && <ErrorBox message={err} />}
        <Field label="Name">
          <input className="input" required minLength={2} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        </Field>
        <Field label="Email">
          <input type="email" className="input" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
        </Field>
        <Field label="Password">
          <input className="input" required minLength={6} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
        </Field>
        <Field label="Role">
          <select className="input" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}>
            <option value="user">Student</option>
            <option value="admin">Admin</option>
          </select>
        </Field>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="btn-light">
            Cancel
          </button>
          <button className="btn-primary">Add</button>
        </div>
      </form>
    </Modal>
  );
}

function ResetPassword({ user, onClose }) {
  const toast = useToast();
  const [pw, setPw] = useState('');
  const [err, setErr] = useState('');
  const save = async (e) => {
    e.preventDefault();
    try {
      await patch(`/admin/users/${user.id}`, { newPassword: pw });
      toast('Password changed');
      onClose();
    } catch (e2) {
      setErr(e2.message);
    }
  };
  return (
    <Modal title={`New password for ${user.name}`} onClose={onClose}>
      <form onSubmit={save} className="space-y-3">
        {err && <ErrorBox message={err} />}
        <Field label="New password" hint="At least 6 characters. Tell the student the new password.">
          <input className="input" required minLength={6} value={pw} onChange={(e) => setPw(e.target.value)} />
        </Field>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="btn-light">
            Cancel
          </button>
          <button className="btn-primary">Save password</button>
        </div>
      </form>
    </Modal>
  );
}

// Turns Premium on (adds days to any time left) or off for one student.
function GivePremium({ user, onClose, onDone }) {
  const toast = useToast();
  const [days, setDays] = useState(30);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const send = async (d) => {
    setErr('');
    setBusy(true);
    try {
      const r = await patch(`/admin/users/${user.id}`, { premiumDays: d });
      toast(d ? `Premium on till ${formatDate(r.user.premiumUntil)}` : 'Premium removed');
      onDone();
    } catch (e) {
      setErr(e.message);
      setBusy(false);
    }
  };
  return (
    <Modal title={`Premium for ${user.name}`} onClose={onClose}>
      <div className="space-y-3">
        {err && <ErrorBox message={err} />}
        <p className="text-sm text-slate-600">
          {user.isPremium ? (
            <>
              Premium now ends on <b>{formatDate(user.premiumUntil)}</b>. New days are added after that date.
            </>
          ) : (
            'This student is on the free plan. Turn on Premium after you receive the payment.'
          )}
        </p>
        <div className="grid grid-cols-4 gap-2">
          {[30, 90, 180, 365].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setDays(d)}
              aria-pressed={days === d}
              className={`rounded-xl border-2 py-2 text-sm font-black ${days === d ? 'border-amber-500 bg-amber-50 text-amber-900' : 'border-slate-200 text-slate-600'}`}
            >
              {d === 365 ? '1 year' : `${d} days`}
            </button>
          ))}
        </div>
        <Field label="Or number of days">
          <input type="number" min={1} max={3650} className="input" value={days} onChange={(e) => setDays(Number(e.target.value))} />
        </Field>
        <div className="flex flex-wrap justify-between gap-2 pt-1">
          {user.isPremium ? (
            <button type="button" disabled={busy} onClick={() => send(0)} className="btn-light text-rose-600">
              Remove Premium
            </button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className="btn-light">
              Cancel
            </button>
            <button
              type="button"
              disabled={busy || !(days >= 1 && days <= 3650)}
              onClick={() => send(Math.round(days))}
              className="btn-primary"
            >
              {user.isPremium ? `Add ${days} days` : `Give ${days} days`}
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
