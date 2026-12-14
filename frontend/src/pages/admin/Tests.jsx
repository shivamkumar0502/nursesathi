import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Plus, ListChecks } from 'lucide-react';
import { useApi } from '../../lib/hooks';
import { post, put, del } from '../../lib/api';
import { useSite } from '../../lib/site';
import { examCategories } from '../../lib/exams';
import { Loader, ErrorBox, Empty } from '../../components/ui';
import { Modal, Field, Toggle, TagsInput, ConfirmButton, PageTitle, Badge, useToast } from '../../components/admin/ui';

const blank = {
  title: '',
  examType: '',
  kind: 'mock',
  durationMinutes: 30,
  negativeMarking: 0.33,
  difficulty: 'Moderate',
  tags: [],
  description: '',
  isPublished: true,
  isFeatured: true,
  isFree: true,
  sortOrder: 0,
};

function TestForm({ initial, onClose, onSaved }) {
  const toast = useToast();
  const { site } = useSite();
  const exams = examCategories(site);
  const [f, setF] = useState({ ...initial, examType: initial.examType || exams[0] });
  const [err, setErr] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e?.target ? e.target.value : e });
  const save = async (e) => {
    e.preventDefault();
    const body = {
      ...f,
      durationMinutes: Number(f.durationMinutes),
      negativeMarking: Number(f.negativeMarking),
      sortOrder: Number(f.sortOrder) || 0,
    };
    try {
      const d = f.id ? await put(`/admin/tests/${f.id}`, body) : await post('/admin/tests', body);
      toast('Test saved');
      onSaved(d.test, !f.id);
    } catch (e2) {
      setErr(e2.message);
    }
  };
  return (
    <Modal title={f.id ? 'Edit test' : 'New test'} onClose={onClose} wide>
      <form onSubmit={save} className="space-y-3">
        {err && <ErrorBox message={err} />}
        <Field label="Test name *">
          <input
            className="input"
            required
            minLength={3}
            value={f.title}
            onChange={set('title')}
            placeholder="AIIMS NORCET 2026 - Grand Mock 02"
          />
        </Field>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Exam *" hint="Category students filter by">
            <select className="input" required value={f.examType} onChange={set('examType')}>
              {exams.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
              {f.examType && !exams.includes(f.examType) && <option value={f.examType}>{f.examType} (old name)</option>}
            </select>
          </Field>
          <Field label="Type">
            <select className="input" value={f.kind} onChange={set('kind')}>
              <option value="mock">Mock test</option>
              <option value="pyq">PYQ (previous year)</option>
            </select>
          </Field>
          <Field label="Difficulty">
            <input className="input" value={f.difficulty} onChange={set('difficulty')} />
          </Field>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Time (minutes) *">
            <input type="number" min={1} max={600} required className="input" value={f.durationMinutes} onChange={set('durationMinutes')} />
          </Field>
          <Field label="Negative mark per wrong answer">
            <input
              type="number"
              step="0.01"
              min={0}
              max={5}
              className="input"
              value={f.negativeMarking}
              onChange={set('negativeMarking')}
            />
          </Field>
          <Field label="Order" hint="Smaller number shows first">
            <input type="number" className="input" value={f.sortOrder} onChange={set('sortOrder')} />
          </Field>
        </div>
        <Field label="Tags" hint="Comma separated">
          <TagsInput value={f.tags} onChange={set('tags')} placeholder="High-Yield, AIIMS Pattern" />
        </Field>
        <Field label="Short description (optional)">
          <textarea className="input" rows={2} value={f.description} onChange={set('description')} />
        </Field>
        <div className="flex flex-wrap gap-5 rounded-xl bg-slate-50 p-3">
          <Toggle checked={f.isPublished} onChange={set('isPublished')} label="Show on site" />
          <Toggle checked={f.isFeatured} onChange={set('isFeatured')} label="Show on home page" />
          <Toggle checked={!f.isFree} onChange={(v) => setF({ ...f, isFree: !v })} label="Premium test (paid students only)" />
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="btn-light">
            Cancel
          </button>
          <button className="btn-primary">Save test</button>
        </div>
      </form>
    </Modal>
  );
}

export default function TestsPage() {
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const { data, error, loading, reload } = useApi('/admin/tests');
  const [editing, setEditing] = useState(null);

  useEffect(() => {
    if (params.get('new')) {
      setEditing(blank);
      setParams({}, { replace: true });
    }
  }, [params, setParams]);

  return (
    <>
      <PageTitle
        title="Tests & questions"
        sub="Create mock tests and PYQs, then add questions with full explanations."
        action={
          <button onClick={() => setEditing(blank)} className="btn-primary">
            <Plus className="h-4 w-4" /> New test
          </button>
        }
      />
      {loading && <Loader />}
      {error && <ErrorBox message={error} onRetry={reload} />}
      {data && data.tests.length === 0 && <Empty title="No tests yet" />}
      <div className="space-y-2">
        {data?.tests.map((t) => (
          <div key={t.id} className="card flex flex-wrap items-center gap-3 p-4">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap gap-1.5">
                <Badge color="blue">{t.examType}</Badge>
                <Badge color={t.kind === 'pyq' ? 'red' : 'slate'}>{t.kind === 'pyq' ? 'PYQ' : 'Mock'}</Badge>
                {!t.isPublished && <Badge>Hidden</Badge>}
                {t.isFeatured && <Badge color="slate">Home page</Badge>}
                {t.isFree === false && <Badge color="amber">Premium</Badge>}
              </div>
              <div className="mt-1 font-bold text-slate-900">{t.title}</div>
              <div className="text-xs text-slate-500">
                {t.totalQuestions} questions • {t.durationMinutes} min • -{t.negativeMarking} per wrong • {t.attemptsCount} attempts
              </div>
            </div>
            <div className="flex items-center gap-1">
              <Link to={`/admin/tests/${t.id}`} className="btn-light px-3 py-1.5 text-xs">
                <ListChecks className="h-3.5 w-3.5" /> Questions
              </Link>
              <button onClick={() => setEditing(t)} className="rounded-lg px-2.5 py-1 text-xs font-bold text-nurse-700 hover:bg-nurse-50">
                Edit
              </button>
              <ConfirmButton
                confirmText="Delete test + results?"
                onConfirm={async () => {
                  await del(`/admin/tests/${t.id}`).catch((e) => toast(e.message, 'error'));
                  toast('Test deleted');
                  reload();
                }}
              />
            </div>
          </div>
        ))}
      </div>
      {editing && (
        <TestForm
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
