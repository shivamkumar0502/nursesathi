import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, Star, ExternalLink } from 'lucide-react';
import { useApi } from '../../lib/hooks';
import { post, put, del } from '../../lib/api';
import { formatDate } from '../../lib/format';
import { Loader, ErrorBox, Empty } from '../../components/ui';
import { DeadlineBadge } from '../../components/JobCard';
import { Modal, Field, Toggle, TagsInput, LinksEditor, ConfirmButton, PageTitle, Badge, Pager, useToast } from '../../components/admin/ui';

const blank = {
  title: '',
  organization: '',
  description: '',
  location: '',
  vacancies: '',
  qualification: '',
  salary: '',
  startDate: '',
  lastDate: '',
  examDate: '',
  links: [{ label: 'Official notification', url: '' }],
  tags: [],
  isImportant: false,
  isPublished: true,
  notifyUsers: true,
};

function JobForm({ initial, onClose, onSaved }) {
  const toast = useToast();
  const [f, setF] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e?.target ? e.target.value : e });

  const save = async (e) => {
    e.preventDefault();
    setErr('');
    setBusy(true);
    const body = { ...f, links: f.links.filter((l) => l.label.trim() || l.url.trim()) };
    try {
      if (f.id) await put(`/admin/jobs/${f.id}`, body);
      else await post('/admin/jobs', body);
      toast(f.id ? 'Job updated' : body.notifyUsers && body.isPublished ? 'Job added and students notified' : 'Job added');
      onSaved();
    } catch (e2) {
      setErr(e2.message);
      setBusy(false);
    }
  };

  return (
    <Modal title={f.id ? 'Edit job alert' : 'New job alert'} onClose={onClose} wide>
      <form onSubmit={save} className="space-y-4">
        {err && <ErrorBox message={err} />}
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Job title *">
            <input
              className="input"
              required
              minLength={3}
              value={f.title}
              onChange={set('title')}
              placeholder="Nursing Officer Recruitment 2026"
            />
          </Field>
          <Field label="Organisation *">
            <input
              className="input"
              required
              minLength={2}
              value={f.organization}
              onChange={set('organization')}
              placeholder="AIIMS New Delhi"
            />
          </Field>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Application starts">
            <input type="date" className="input" value={f.startDate || ''} onChange={set('startDate')} />
          </Field>
          <Field label="Last date to apply">
            <input type="date" className="input" value={f.lastDate || ''} onChange={set('lastDate')} />
          </Field>
          <Field label="Exam date">
            <input type="date" className="input" value={f.examDate || ''} onChange={set('examDate')} />
          </Field>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Vacancies">
            <input className="input" value={f.vacancies} onChange={set('vacancies')} placeholder="3055" />
          </Field>
          <Field label="Location">
            <input className="input" value={f.location} onChange={set('location')} placeholder="All India" />
          </Field>
          <Field label="Qualification">
            <input className="input" value={f.qualification} onChange={set('qualification')} placeholder="B.Sc Nursing / GNM" />
          </Field>
          <Field label="Salary / Pay level">
            <input className="input" value={f.salary} onChange={set('salary')} placeholder="Level 7" />
          </Field>
        </div>
        <Field label="Details" hint="Eligibility, age limit, fee, how to apply… New lines are kept.">
          <textarea className="input" rows={5} value={f.description} onChange={set('description')} />
        </Field>
        <Field label="Links" hint="Official notice, apply online, admit card, result… Each link must start with https://">
          <LinksEditor value={f.links} onChange={set('links')} />
        </Field>
        <Field label="Tags" hint="Comma separated">
          <TagsInput value={f.tags} onChange={set('tags')} placeholder="AIIMS, NORCET, Central Govt" />
        </Field>
        <div className="flex flex-wrap gap-5 rounded-xl bg-slate-50 p-3">
          <Toggle checked={f.isPublished} onChange={set('isPublished')} label="Show on site" />
          <Toggle checked={f.isImportant} onChange={set('isImportant')} label="Mark as important (pinned on top)" />
          <Toggle
            checked={f.notifyUsers}
            onChange={set('notifyUsers')}
            label={f.id ? 'Send an "updated" notification' : 'Send notification to all students'}
          />
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="btn-light">
            Cancel
          </button>
          <button disabled={busy} className="btn-primary">
            {busy ? 'Saving…' : 'Save job'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export default function JobsPage() {
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const [page, setPage] = useState(1);
  const { data, error, loading, reload } = useApi(`/admin/jobs?page=${page}&limit=50`);
  const [editing, setEditing] = useState(null);

  useEffect(() => {
    if (params.get('new')) {
      setEditing(blank);
      setParams({}, { replace: true });
    }
  }, [params, setParams]);

  const remove = async (id) => {
    try {
      await del(`/admin/jobs/${id}`);
      toast('Job deleted');
      reload();
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  return (
    <>
      <PageTitle
        title="Job alerts"
        sub="Add vacancies with dates and links. Students get a notification."
        action={
          <button onClick={() => setEditing(blank)} className="btn-primary">
            <Plus className="h-4 w-4" /> Add job
          </button>
        }
      />
      {loading && <Loader />}
      {error && <ErrorBox message={error} onRetry={reload} />}
      {data && data.jobs.length === 0 && <Empty title="No job alerts yet" text="Click “Add job” to post the first one." />}
      <div className="space-y-2">
        {data?.jobs.map((j) => (
          <div key={j.id} className="card flex flex-wrap items-center gap-3 p-4">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <DeadlineBadge lastDate={j.lastDate} />
                {!j.isPublished && <Badge>Hidden</Badge>}
                {j.isImportant && (
                  <Badge color="amber">
                    <Star className="mr-0.5 inline h-3 w-3" />
                    Important
                  </Badge>
                )}
              </div>
              <div className="mt-1 font-bold text-slate-900">{j.title}</div>
              <div className="text-xs text-slate-500">
                {j.organization}
                {j.lastDate && ` • Last date ${formatDate(j.lastDate)}`}
                {j.examDate && ` • Exam ${formatDate(j.examDate)}`}
                {` • ${j.links.length} link${j.links.length === 1 ? '' : 's'}`}
              </div>
            </div>
            <div className="flex items-center gap-1">
              <a
                href={`/jobs/${j.id}`}
                target="_blank"
                rel="noreferrer"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                title="View on site"
              >
                <ExternalLink className="h-4 w-4" />
              </a>
              <button
                onClick={() =>
                  setEditing({
                    ...blank,
                    ...j,
                    startDate: j.startDate || '',
                    lastDate: j.lastDate || '',
                    examDate: j.examDate || '',
                    notifyUsers: false,
                  })
                }
                className="rounded-lg px-2.5 py-1 text-xs font-bold text-nurse-700 hover:bg-nurse-50"
              >
                Edit
              </button>
              <ConfirmButton onConfirm={() => remove(j.id)} />
            </div>
          </div>
        ))}
      </div>
      {data && <Pager page={page} total={data.total} limit={data.limit} onPage={setPage} />}
      {editing && (
        <JobForm
          initial={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            reload();
          }}
        />
      )}
    </>
  );
}
