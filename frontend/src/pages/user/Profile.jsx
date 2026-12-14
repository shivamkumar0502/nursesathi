import { PremiumStatus } from '../../components/Premium';
import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { TrendingUp, Target, CheckCircle2, XCircle, LogOut, ChevronRight, Shield } from 'lucide-react';
import { useAuth } from '../../lib/auth';
import { useApi, useTitle } from '../../lib/hooks';
import { formatDate, minsSecs } from '../../lib/format';
import { Loader, ErrorBox, Empty } from '../../components/ui';
import { StateSelect } from './Auth';

export default function Profile() {
  const { user, logout, updateProfile, isAdmin } = useAuth();
  const navigate = useNavigate();
  const [page, setPage] = useState(1);
  const { data, error, loading, reload } = useApi(`/me/attempts?page=${page}&limit=10`);
  const [edit, setEdit] = useState(false);
  const [form, setForm] = useState({ name: user.name, phone: user.phone, state: user.state, currentPassword: '', newPassword: '' });
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  useTitle('My Profile');

  const save = async (e) => {
    e.preventDefault();
    setErr('');
    setMsg('');
    const body = { name: form.name, phone: form.phone, state: form.state };
    if (form.newPassword) Object.assign(body, { currentPassword: form.currentPassword, newPassword: form.newPassword });
    try {
      await updateProfile(body);
      setMsg('Saved.');
      setForm((f) => ({ ...f, currentPassword: '', newPassword: '' }));
      setEdit(false);
    } catch (e2) {
      setErr(e2.message);
    }
  };

  const s = data?.summary;

  return (
    <div className="page">
      <div className="rounded-3xl bg-gradient-to-br from-nurse-900 to-nurse-800 p-4 text-white shadow-lg">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-400 text-xl font-black text-nurse-950">
            {user.name.charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-base font-black">{user.name}</div>
            <PremiumStatus user={user} />
            <div className="truncate text-[11px] text-nurse-200">
              {user.email}
              {user.state ? ` • ${user.state}` : ''}
            </div>
          </div>
          <button
            onClick={() => {
              logout();
              navigate('/');
            }}
            className="flex items-center gap-1 rounded-xl bg-white/10 px-2.5 py-1.5 text-[11px] font-bold hover:bg-white/20"
          >
            <LogOut className="h-3.5 w-3.5" /> Log out
          </button>
        </div>
        {s && (
          <div className="mt-4 grid grid-cols-4 gap-2 border-t border-nurse-700/60 pt-3 text-center md:gap-4">
            <Stat icon={Target} label="Tests" value={s.totalAttempts} />
            <Stat icon={TrendingUp} label="Accuracy" value={`${s.avgAccuracy}%`} />
            <Stat icon={CheckCircle2} label="Correct" value={s.totalCorrect} />
            <Stat icon={XCircle} label="Wrong" value={s.totalIncorrect} />
          </div>
        )}
      </div>

      {isAdmin && (
        <Link
          to="/admin"
          className="flex items-center justify-between rounded-2xl border border-amber-300 bg-amber-50 p-3 text-sm font-bold text-amber-900"
        >
          <span className="flex items-center gap-2">
            <Shield className="h-4 w-4" /> Open admin panel
          </span>
          <ChevronRight className="h-4 w-4" />
        </Link>
      )}

      <div className="grid gap-4 md:grid-cols-5 md:items-start md:gap-6">
        <div className="card min-w-0 p-4 md:col-span-3">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-800">My test history</h3>
            <span className="text-[10px] text-slate-500">Tap to see result</span>
          </div>
          {loading && <Loader />}
          {error && <ErrorBox message={error} onRetry={reload} />}
          {data && data.attempts.length === 0 && page === 1 && (
            <Empty title="No tests taken yet" text="Take your first mock test to see your score and rank here.">
              <Link to="/tests" className="btn-primary">
                Browse tests
              </Link>
            </Empty>
          )}
          <div className="space-y-2">
            {data?.attempts.map((a) => (
              <Link
                key={a.id}
                to={`/results/${a.id}`}
                className="flex items-center justify-between gap-2 rounded-2xl border border-slate-100 bg-slate-50 p-3 transition hover:border-nurse-200 active:bg-slate-100"
              >
                <div className="min-w-0">
                  <div className="truncate text-xs font-bold text-slate-900">{a.testTitle}</div>
                  <div className="text-[10px] text-slate-500">
                    {formatDate(a.createdAt)} • {minsSecs(a.timeSpent)} • {a.correct}✓ {a.incorrect}✗
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <div className="text-sm font-black text-nurse-800">
                    {a.score.toFixed(2)}
                    <span className="text-[10px] font-medium text-slate-400">/{a.total}</span>
                  </div>
                  <div className="text-[10px] font-semibold text-emerald-600">{a.accuracy}%</div>
                </div>
              </Link>
            ))}
          </div>
          {data && (page > 1 || data.attempts.length === 10) && (
            <div className="mt-3 flex justify-between">
              <button disabled={page === 1} onClick={() => setPage(page - 1)} className="btn-light px-3 py-1.5 text-xs">
                Newer
              </button>
              <button disabled={data.attempts.length < 10} onClick={() => setPage(page + 1)} className="btn-light px-3 py-1.5 text-xs">
                Older
              </button>
            </div>
          )}
        </div>

        <div className="card min-w-0 p-4 md:col-span-2">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-800">My details</h3>
            {!edit && (
              <button onClick={() => setEdit(true)} className="min-h-[36px] px-2 text-xs font-bold text-nurse-700">
                Edit
              </button>
            )}
          </div>
          {!edit && (
            <dl className="mt-2 space-y-2 text-xs">
              {[
                ['Name', user.name],
                ['Email', user.email],
                ['Mobile', user.phone || '—'],
                ['State', user.state || '—'],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-3 border-b border-slate-100 pb-2 last:border-0">
                  <dt className="text-slate-500">{k}</dt>
                  <dd className="min-w-0 truncate font-semibold text-slate-800">{v}</dd>
                </div>
              ))}
            </dl>
          )}
          {msg && <div className="mt-2 text-xs font-semibold text-emerald-700">{msg}</div>}
          {edit && (
            <form onSubmit={save} className="mt-3 space-y-3">
              {err && <ErrorBox message={err} />}
              <div>
                <label className="label">Name</label>
                <input
                  className="input"
                  required
                  minLength={2}
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="label">Mobile</label>
                  <input className="input" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
                </div>
                <div>
                  <label className="label">State</label>
                  <StateSelect value={form.state} onChange={(v) => setForm({ ...form, state: v })} />
                </div>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <div className="mb-2 text-[11px] font-bold text-slate-600">Change password (optional)</div>
                <input
                  type="password"
                  placeholder="Current password"
                  className="input mb-2"
                  value={form.currentPassword}
                  onChange={(e) => setForm({ ...form, currentPassword: e.target.value })}
                />
                <input
                  type="password"
                  placeholder="New password (6+ characters)"
                  minLength={6}
                  className="input"
                  value={form.newPassword}
                  onChange={(e) => setForm({ ...form, newPassword: e.target.value })}
                />
              </div>
              <div className="flex gap-2">
                <button type="button" onClick={() => setEdit(false)} className="btn-light flex-1">
                  Cancel
                </button>
                <button className="btn-primary flex-1">Save</button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

function Stat({ icon: I, label, value }) {
  return (
    <div className="rounded-2xl bg-white/10 p-2">
      <I className="mx-auto h-4 w-4 text-amber-300" />
      <div className="mt-0.5 text-sm font-black">{value}</div>
      <div className="text-[9px] text-nurse-200">{label}</div>
    </div>
  );
}

// "Explanations" tile: open the solutions of the latest attempt.
export function LatestExplanations() {
  const { data, loading } = useApi('/me/attempts?limit=1');
  if (loading) return <Loader />;
  const a = data?.attempts?.[0];
  if (a) return <Navigate to={`/results/${a.id}/solutions`} replace />;
  return (
    <div className="page-narrow">
      <Empty title="No explanations yet" text="Explanations open after you submit a test. Take one now!">
        <Link to="/tests" className="btn-primary">
          Browse tests
        </Link>
      </Empty>
    </div>
  );
}
