import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../lib/auth';
import { useSite } from '../../lib/site';
import { useTitle } from '../../lib/hooks';
import { ErrorBox } from '../../components/ui';

function Shell({ title, sub, children }) {
  const { site } = useSite();
  useTitle(title);
  return (
    <div className="page mx-auto max-w-md md:max-w-md md:pt-12 lg:max-w-md">
      <div className="mb-4 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border-2 border-amber-400 bg-white text-2xl shadow">
          🩺
        </div>
        <h1 className="mt-2 text-lg font-black text-slate-900 md:text-xl">{title}</h1>
        <p className="text-xs text-slate-500">{sub || `${site?.brandName || 'NURSE'} ${site?.brandHighlight || 'SATHI'}`}</p>
      </div>
      <div className="card p-5 md:p-6">{children}</div>
    </div>
  );
}

export { RequireAuth } from '../../components/RequireAuth';

export function Login() {
  const { login, user } = useAuth();
  const navigate = useNavigate();
  const loc = useLocation();
  const [form, setForm] = useState({ email: '', password: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const from = loc.state?.from;

  if (user) return <Navigate to={from || (user.role === 'admin' ? '/admin' : '/')} replace />;

  const submit = async (e) => {
    e.preventDefault();
    setErr('');
    setBusy(true);
    try {
      const u = await login(form.email, form.password);
      navigate(from || (u.role === 'admin' ? '/admin' : '/'), { replace: true });
    } catch (e2) {
      setErr(e2.message);
      setBusy(false);
    }
  };

  return (
    <Shell title="Log in" sub={from ? 'Please log in to continue' : undefined}>
      <form onSubmit={submit} className="space-y-3">
        {err && <ErrorBox message={err} />}
        <div>
          <label className="label" htmlFor="email">
            Email
          </label>
          <input
            id="email"
            type="email"
            required
            autoComplete="email"
            inputMode="email"
            className="input"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
          />
        </div>
        <div>
          <label className="label" htmlFor="password">
            Password
          </label>
          <input
            id="password"
            type="password"
            required
            autoComplete="current-password"
            className="input"
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
          />
        </div>
        <button disabled={busy} className="btn-primary w-full py-2.5">
          {busy ? 'Logging in…' : 'Log in'}
        </button>
        <p className="text-center text-xs text-slate-500">
          New here?{' '}
          <Link to="/register" state={loc.state} className="font-bold text-nurse-700">
            Create a free account
          </Link>
        </p>
      </form>
    </Shell>
  );
}

const STATES = [
  'Andhra Pradesh',
  'Assam',
  'Bihar',
  'Chhattisgarh',
  'Delhi',
  'Goa',
  'Gujarat',
  'Haryana',
  'Himachal Pradesh',
  'Jammu & Kashmir',
  'Jharkhand',
  'Karnataka',
  'Kerala',
  'Madhya Pradesh',
  'Maharashtra',
  'Manipur',
  'Meghalaya',
  'Mizoram',
  'Nagaland',
  'Odisha',
  'Punjab',
  'Rajasthan',
  'Sikkim',
  'Tamil Nadu',
  'Telangana',
  'Tripura',
  'Uttar Pradesh',
  'Uttarakhand',
  'West Bengal',
  'Other',
];

export function StateSelect({ value, onChange, id = 'state' }) {
  return (
    <select id={id} className="input" value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">Select your state</option>
      {STATES.map((s) => (
        <option key={s}>{s}</option>
      ))}
    </select>
  );
}

export function Register() {
  const { register, user } = useAuth();
  const navigate = useNavigate();
  const loc = useLocation();
  const [form, setForm] = useState({ name: '', email: '', phone: '', state: '', password: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const from = loc.state?.from;

  if (user) return <Navigate to={from || '/'} replace />;
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setErr('');
    setBusy(true);
    try {
      await register(form);
      navigate(from || '/', { replace: true });
    } catch (e2) {
      setErr(e2.message);
      setBusy(false);
    }
  };

  return (
    <Shell title="Create your account" sub="Free — save your scores and see your all-India rank">
      <form onSubmit={submit} className="space-y-3">
        {err && <ErrorBox message={err} />}
        <div>
          <label className="label" htmlFor="name">
            Full name
          </label>
          <input id="name" required minLength={2} autoComplete="name" className="input" value={form.name} onChange={set('name')} />
        </div>
        <div>
          <label className="label" htmlFor="remail">
            Email
          </label>
          <input
            id="remail"
            type="email"
            required
            autoComplete="email"
            inputMode="email"
            className="input"
            value={form.email}
            onChange={set('email')}
          />
        </div>
        <div className="grid gap-3 min-[400px]:grid-cols-2 min-[400px]:gap-2">
          <div>
            <label className="label" htmlFor="phone">
              Mobile (optional)
            </label>
            <input
              id="phone"
              type="tel"
              inputMode="numeric"
              autoComplete="tel"
              maxLength={15}
              className="input"
              value={form.phone}
              onChange={set('phone')}
            />
          </div>
          <div>
            <label className="label" htmlFor="state">
              State
            </label>
            <StateSelect value={form.state} onChange={(v) => setForm({ ...form, state: v })} />
          </div>
        </div>
        <div>
          <label className="label" htmlFor="rpassword">
            Password
          </label>
          <input
            id="rpassword"
            type="password"
            required
            minLength={6}
            autoComplete="new-password"
            className="input"
            value={form.password}
            onChange={set('password')}
          />
          <p className="mt-1 text-[10px] text-slate-400">At least 6 characters.</p>
        </div>
        <button disabled={busy} className="btn-primary w-full py-2.5">
          {busy ? 'Creating account…' : 'Create account'}
        </button>
        <p className="text-center text-xs text-slate-500">
          Already have an account?{' '}
          <Link to="/login" state={loc.state} className="font-bold text-nurse-700">
            Log in
          </Link>
        </p>
      </form>
    </Shell>
  );
}
