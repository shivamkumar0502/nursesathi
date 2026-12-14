import { useState } from 'react';
import { Send } from 'lucide-react';
import { useApi } from '../../lib/hooks';
import { post, del } from '../../lib/api';
import { timeAgo } from '../../lib/format';
import { Loader, ErrorBox } from '../../components/ui';
import { Field, ConfirmButton, PageTitle, Badge, useToast } from '../../components/admin/ui';

const blank = { type: 'general', title: '', message: '', link: '', linkLabel: '' };

export default function NotificationsPage() {
  const toast = useToast();
  const { data, error, loading, reload } = useApi('/admin/notifications');
  const [f, setF] = useState(blank);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const send = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErr('');
    try {
      await post('/admin/notifications', f);
      toast('Notification sent to all students');
      setF(blank);
      reload();
    } catch (e2) {
      setErr(e2.message);
    }
    setBusy(false);
  };

  const remove = async (id) => {
    await del(`/admin/notifications/${id}`).catch((e) => toast(e.message, 'error'));
    reload();
  };

  return (
    <>
      <PageTitle title="Notifications" sub="Messages appear under the bell icon for every student. Job alerts send one by themselves." />
      <div className="grid gap-5 lg:grid-cols-5">
        <form onSubmit={send} className="card space-y-3 p-4 lg:col-span-2">
          <h3 className="text-sm font-black text-slate-800">Send a new notification</h3>
          {err && <ErrorBox message={err} />}
          <Field label="Type">
            <select className="input" value={f.type} onChange={set('type')}>
              <option value="general">General announcement</option>
              <option value="test">New test / result</option>
              <option value="job">Job related</option>
            </select>
          </Field>
          <Field label="Title *">
            <input
              className="input"
              required
              minLength={2}
              value={f.title}
              onChange={set('title')}
              placeholder="NORCET admit card released"
            />
          </Field>
          <Field label="Message">
            <textarea className="input" rows={3} value={f.message} onChange={set('message')} />
          </Field>
          <Field label="Link" hint="A page on this site (like /tests) or a full web address (https://…)">
            <input className="input" value={f.link} onChange={set('link')} placeholder="https://… or /tests" />
          </Field>
          <Field label="Link button text">
            <input className="input" value={f.linkLabel} onChange={set('linkLabel')} placeholder="Download admit card" />
          </Field>
          <button disabled={busy} className="btn-primary w-full">
            <Send className="h-4 w-4" /> {busy ? 'Sending…' : 'Send to all students'}
          </button>
        </form>

        <div className="card p-4 lg:col-span-3">
          <h3 className="mb-3 text-sm font-black text-slate-800">Sent notifications</h3>
          {loading && <Loader />}
          {error && <ErrorBox message={error} onRetry={reload} />}
          <div className="divide-y divide-slate-100">
            {data?.notifications.map((n) => (
              <div key={n.id} className="flex items-start gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <Badge color={n.type === 'job' ? 'amber' : n.type === 'test' ? 'green' : 'blue'}>{n.type}</Badge>
                    <span className="text-[11px] text-slate-400">{timeAgo(n.createdAt)}</span>
                  </div>
                  <div className="mt-1 text-sm font-bold text-slate-900">{n.title}</div>
                  {n.message && <div className="text-xs text-slate-500">{n.message}</div>}
                  {n.link && <div className="mt-0.5 truncate text-[11px] text-nurse-600">{n.link}</div>}
                </div>
                <ConfirmButton onConfirm={() => remove(n.id)} />
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
