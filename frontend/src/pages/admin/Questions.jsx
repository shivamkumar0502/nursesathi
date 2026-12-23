import { useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Plus, Upload, Trash2, ImagePlus } from 'lucide-react';
import { useApi } from '../../lib/hooks';
import { post, put, del, fileUrl, uploadQuestionImage, imageFileError, IMAGE_TYPES } from '../../lib/api';
import { Loader, ErrorBox, Empty } from '../../components/ui';
import { Modal, Field, LinesInput, ConfirmButton, PageTitle, Badge, useToast } from '../../components/admin/ui';

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];
const blank = {
  qNum: '',
  exam: '',
  subject: '',
  topic: '',
  level: 'Moderate',
  question: '',
  imageUrl: '',
  options: LETTERS.slice(0, 4).map((id) => ({ id, text: '' })),
  correctAnswer: 'A',
  explanation: [],
  whyOtherOptionsWrong: [],
  priorityNursingTip: '',
  examTip: '',
  highYieldKeyPoints: [],
};

function QuestionForm({ testId, initial, onClose, onSaved }) {
  const toast = useToast();
  const [f, setF] = useState(initial);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [imageBusy, setImageBusy] = useState(false);

  const onPickImage = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const problem = imageFileError(file);
    setErr(problem);
    if (problem) return;
    setImageBusy(true);
    try {
      const uploaded = await uploadQuestionImage(file);
      setF((cur) => ({ ...cur, imageUrl: uploaded.url }));
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setImageBusy(false);
    }
  };
  const set = (k) => (e) => setF({ ...f, [k]: e?.target ? e.target.value : e });

  const setOption = (i, text) => setF({ ...f, options: f.options.map((o, j) => (j === i ? { ...o, text } : o)) });
  const addOption = () => f.options.length < 6 && setF({ ...f, options: [...f.options, { id: LETTERS[f.options.length], text: '' }] });
  const removeOption = (i) => {
    const options = f.options.filter((_, j) => j !== i).map((o, j) => ({ ...o, id: LETTERS[j] }));
    setF({ ...f, options, correctAnswer: options.some((o) => o.id === f.correctAnswer) ? f.correctAnswer : 'A' });
  };

  // "Why wrong" text for each option that is not the answer.
  const whyFor = (id) => f.whyOtherOptionsWrong.find((w) => w.option === id)?.text || '';
  const setWhy = (id, text) => {
    const opt = f.options.find((o) => o.id === id);
    const rest = f.whyOtherOptionsWrong.filter((w) => w.option !== id);
    setF({
      ...f,
      whyOtherOptionsWrong: text
        ? [...rest, { option: id, title: opt?.text || '', text }].sort((a, b) => a.option.localeCompare(b.option))
        : rest,
    });
  };

  const save = async (e) => {
    e.preventDefault();
    setErr('');
    setBusy(true);
    const body = {
      ...f,
      qNum: f.qNum ? Number(f.qNum) : undefined,
      whyOtherOptionsWrong: f.whyOtherOptionsWrong
        .filter((w) => w.option !== f.correctAnswer && f.options.some((o) => o.id === w.option))
        .map((w) => ({ ...w, title: f.options.find((o) => o.id === w.option)?.text || w.title })),
    };
    try {
      if (f.id) await put(`/admin/questions/${f.id}`, body);
      else await post(`/admin/tests/${testId}/questions`, body);
      toast('Question saved');
      onSaved(!f.id);
    } catch (e2) {
      setErr(e2.message);
    }
    setBusy(false);
  };

  return (
    <Modal title={f.id ? `Edit question ${f.qNum}` : 'New question'} onClose={onClose} wide>
      <form onSubmit={save} className="space-y-4">
        {err && <ErrorBox message={err} />}
        <div className="grid gap-3 sm:grid-cols-4">
          <Field label="No." hint="Blank = next">
            <input type="number" min={1} className="input" value={f.qNum} onChange={set('qNum')} />
          </Field>
          <Field label="Subject">
            <input className="input" value={f.subject} onChange={set('subject')} placeholder="Pharmacology" />
          </Field>
          <Field label="Topic">
            <input className="input" value={f.topic} onChange={set('topic')} />
          </Field>
          <Field label="Level">
            <select className="input" value={f.level} onChange={set('level')}>
              <option>Easy</option>
              <option>Moderate</option>
              <option>Hard</option>
            </select>
          </Field>
        </div>
        <Field label="Source line (optional)" hint="Shown under the question in solutions">
          <input
            className="input"
            value={f.exam}
            onChange={set('exam')}
            placeholder="PGI Chandigarh NO Exam • 18 Nov 2026 • Memory Based"
          />
        </Field>
        <Field label="Question *">
          <textarea className="input" rows={3} required value={f.question} onChange={set('question')} />
        </Field>
        <div>
          <div className="label">Question image (optional)</div>
          {f.imageUrl && (
            <img
              src={fileUrl(f.imageUrl)}
              alt="Question preview"
              className="mb-2 max-h-56 rounded-xl border border-slate-200 bg-white object-contain"
            />
          )}
          <div className="flex flex-wrap items-center gap-2">
            <label className="btn-light cursor-pointer px-3 py-1.5 text-xs">
              <ImagePlus className="h-3.5 w-3.5" /> {imageBusy ? 'Uploading…' : f.imageUrl ? 'Change image' : 'Upload image'}
              <input type="file" accept={IMAGE_TYPES.join(',')} className="hidden" onChange={onPickImage} disabled={imageBusy} />
            </label>
            {f.imageUrl && (
              <button type="button" onClick={() => setF({ ...f, imageUrl: '' })} className="text-xs font-bold text-rose-600">
                Remove image
              </button>
            )}
            <span className="text-[11px] text-slate-400">JPG, PNG or WebP, max 2 MB</span>
          </div>
        </div>

        <div>
          <div className="label">Options * — pick the correct one</div>
          <div className="space-y-2">
            {f.options.map((o, i) => (
              <div key={o.id} className="flex items-center gap-2">
                <label
                  className={`flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl text-sm font-black ${f.correctAnswer === o.id ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-600'}`}
                >
                  <input
                    type="radio"
                    className="sr-only"
                    name="correct"
                    checked={f.correctAnswer === o.id}
                    onChange={() => setF({ ...f, correctAnswer: o.id })}
                  />
                  {o.id}
                </label>
                <input
                  className="input"
                  required
                  value={o.text}
                  onChange={(e) => setOption(i, e.target.value)}
                  placeholder={`Option ${o.id}`}
                />
                {f.options.length > 2 && (
                  <button
                    type="button"
                    onClick={() => removeOption(i)}
                    className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    aria-label="Remove option"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
          {f.options.length < 6 && (
            <button type="button" onClick={addOption} className="btn-light mt-2 px-3 py-1.5 text-xs">
              <Plus className="h-3.5 w-3.5" /> Add option
            </button>
          )}
        </div>

        <Field label="Explanation" hint="One point per line">
          <LinesInput value={f.explanation} onChange={set('explanation')} rows={4} />
        </Field>

        <div>
          <div className="label">Why the other options are wrong</div>
          <div className="space-y-2">
            {f.options
              .filter((o) => o.id !== f.correctAnswer)
              .map((o) => (
                <div key={o.id} className="flex items-start gap-2">
                  <span className="mt-2 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-rose-100 text-[11px] font-black text-rose-700">
                    {o.id}
                  </span>
                  <textarea
                    className="input"
                    rows={1}
                    value={whyFor(o.id)}
                    onChange={(e) => setWhy(o.id, e.target.value)}
                    placeholder={`Why "${o.text || 'option ' + o.id}" is wrong`}
                  />
                </div>
              ))}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Priority nursing tip">
            <textarea className="input" rows={3} value={f.priorityNursingTip} onChange={set('priorityNursingTip')} />
          </Field>
          <Field label="Exam tip">
            <textarea className="input" rows={3} value={f.examTip} onChange={set('examTip')} />
          </Field>
        </div>
        <Field label="High-yield key points" hint="One point per line">
          <LinesInput value={f.highYieldKeyPoints} onChange={set('highYieldKeyPoints')} rows={4} />
        </Field>

        <div className="sticky bottom-0 -mx-5 -mb-5 flex justify-end gap-2 rounded-b-2xl border-t border-slate-100 bg-white px-5 py-3">
          <button type="button" onClick={onClose} className="btn-light">
            Cancel
          </button>
          <button disabled={busy || imageBusy} className="btn-primary">
            {busy ? 'Saving…' : 'Save question'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

const SAMPLE_IMPORT = `[
  {
    "subject": "Pharmacology",
    "topic": "Antidotes",
    "level": "Easy",
    "question": "The antidote for heparin overdose is:",
    "options": [
      { "id": "A", "text": "Vitamin K" },
      { "id": "B", "text": "Protamine sulphate" },
      { "id": "C", "text": "Naloxone" },
      { "id": "D", "text": "Flumazenil" }
    ],
    "correctAnswer": "B",
    "explanation": ["Protamine binds heparin and stops its action."],
    "whyOtherOptionsWrong": [{ "option": "A", "title": "Vitamin K", "text": "Antidote for warfarin." }],
    "priorityNursingTip": "Check aPTT before and after.",
    "examTip": "Heparin → protamine; warfarin → vitamin K.",
    "highYieldKeyPoints": ["1 mg protamine neutralises about 100 units heparin"]
  },
  {
    "subject": "Medical-Surgical Nursing",
    "topic": "Oxygen Therapy",
    "level": "Moderate",
    "question": "Identify the oxygen delivery device shown in the image:",
    "imageUrl": "q2.jpg",
    "options": [
      { "id": "A", "text": "Venturi mask" },
      { "id": "B", "text": "High-flow nasal cannula" },
      { "id": "C", "text": "Non-rebreather mask" },
      { "id": "D", "text": "Simple face mask" }
    ],
    "correctAnswer": "B",
    "explanation": ["It gives heated, humidified oxygen at a high flow through a nasal cannula."]
  }
]`;

// "q2.jpg" in the JSON means one of the chosen files; links are used as they are.
const isLink = (v) => /^https?:\/\//i.test(v) || v.startsWith('/api/');

function ImportBox({ testId, onClose, onDone }) {
  const toast = useToast();
  const [text, setText] = useState('');
  const [err, setErr] = useState('');
  const [files, setFiles] = useState([]);
  const [progress, setProgress] = useState('');
  const uploaded = useRef(new Map()); // File -> url, so a retry does not upload the same image twice

  const onPickFiles = (e) => {
    const picked = Array.from(e.target.files || []);
    e.target.value = '';
    const problem = picked.map(imageFileError).find(Boolean);
    setErr(problem || '');
    if (problem) return;
    setFiles((cur) => {
      const byName = new Map(cur.map((f) => [f.name.toLowerCase(), f]));
      picked.forEach((f) => byName.set(f.name.toLowerCase(), f));
      return [...byName.values()];
    });
  };

  const run = async () => {
    setErr('');
    let list;
    try {
      list = JSON.parse(text);
    } catch {
      setErr('This is not valid JSON. Check commas and brackets.');
      return;
    }
    if (!Array.isArray(list)) {
      setErr('The JSON must be a list: start with [ and end with ].');
      return;
    }
    // Check every image name before uploading anything.
    const byName = new Map(files.map((f) => [f.name.toLowerCase(), f]));
    const needed = new Set();
    for (let i = 0; i < list.length; i++) {
      const image = list[i]?.imageUrl;
      if (!image) continue;
      if (typeof image !== 'string') {
        setErr(`Question ${i + 1}: imageUrl must be text.`);
        return;
      }
      if (isLink(image.trim())) continue;
      const file = byName.get(image.trim().toLowerCase());
      if (!file) {
        setErr(`Question ${i + 1}: image "${image}" is not in the chosen files.`);
        return;
      }
      needed.add(file);
    }
    try {
      let n = 0;
      for (const file of needed) {
        n += 1;
        setProgress(`Uploading image ${n} of ${needed.size}…`);
        if (!uploaded.current.has(file)) uploaded.current.set(file, (await uploadQuestionImage(file)).url);
      }
      setProgress('Importing…');
      const body = list.map((q) => {
        const file = typeof q?.imageUrl === 'string' && byName.get(q.imageUrl.trim().toLowerCase());
        return file ? { ...q, imageUrl: uploaded.current.get(file) } : q;
      });
      const d = await post(`/admin/tests/${testId}/questions/import`, body);
      toast(`${d.imported} questions added`);
      onDone();
    } catch (e) {
      setErr(e.message);
      setProgress('');
    }
  };
  return (
    <Modal title="Add many questions at once" onClose={onClose} wide>
      <p className="mb-2 text-sm text-slate-600">Paste a JSON list of questions in this shape. They are added to the end of the test.</p>
      <pre className="mb-3 max-h-40 overflow-auto rounded-xl bg-slate-900 p-3 text-[11px] text-slate-100">{SAMPLE_IMPORT}</pre>
      <div className="mb-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <label className="btn-light cursor-pointer px-3 py-1.5 text-xs">
            <ImagePlus className="h-3.5 w-3.5" /> Choose images
            <input type="file" multiple accept={IMAGE_TYPES.join(',')} className="hidden" onChange={onPickFiles} disabled={!!progress} />
          </label>
          {files.length > 0 && (
            <>
              <span className="text-xs font-bold text-emerald-700">{files.length} chosen</span>
              <button type="button" onClick={() => setFiles([])} disabled={!!progress} className="text-xs font-bold text-rose-600">
                Clear
              </button>
            </>
          )}
        </div>
        <p className="mt-1.5 text-[11px] text-slate-500">
          For image questions, put the file name in <b>imageUrl</b> (like &quot;q2.jpg&quot;) and choose the same files here. An https:// image link also
          works. JPG, PNG or WebP, max 2 MB each.
        </p>
        {files.length > 0 && <p className="mt-1 max-h-16 overflow-auto break-all text-[11px] text-slate-600">{files.map((f) => f.name).join(', ')}</p>}
      </div>
      {err && <ErrorBox message={err} />}
      <textarea
        className="input mt-2 font-mono text-xs"
        rows={10}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="[ { ... }, { ... } ]"
      />
      <div className="mt-3 flex justify-end gap-2">
        <button onClick={onClose} className="btn-light">
          Cancel
        </button>
        <button onClick={run} disabled={!text.trim() || !!progress} className="btn-primary">
          {progress || 'Import'}
        </button>
      </div>
    </Modal>
  );
}

export default function QuestionsPage() {
  const { id } = useParams();
  const toast = useToast();
  const tests = useApi('/admin/tests');
  const { data, error, loading, reload } = useApi(`/admin/tests/${id}/questions`);
  const [editing, setEditing] = useState(null);
  const [importing, setImporting] = useState(false);
  const test = tests.data?.tests.find((t) => String(t.id) === id);

  return (
    <>
      <Link to="/admin/tests" className="mb-3 inline-flex items-center gap-1 text-sm font-bold text-nurse-700">
        <ArrowLeft className="h-4 w-4" /> All tests
      </Link>
      <PageTitle
        title={test ? test.title : 'Questions'}
        sub={data ? `${data.questions.length} questions` : ''}
        action={
          <div className="flex gap-2">
            <button onClick={() => setImporting(true)} className="btn-light">
              <Upload className="h-4 w-4" /> Bulk add
            </button>
            <button onClick={() => setEditing(blank)} className="btn-primary">
              <Plus className="h-4 w-4" /> Add question
            </button>
          </div>
        }
      />
      {loading && <Loader />}
      {error && <ErrorBox message={error} onRetry={reload} />}
      {data && data.questions.length === 0 && <Empty title="No questions yet" text="Add questions one by one or paste many at once." />}
      <div className="space-y-2">
        {data?.questions.map((q) => (
          <div key={q.id} className="card flex items-start gap-3 p-4">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-nurse-100 text-sm font-black text-nurse-800">
              {q.qNum}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap gap-1.5">
                {q.subject && <Badge color="blue">{q.subject}</Badge>}
                <Badge color={q.level === 'Hard' ? 'red' : q.level === 'Easy' ? 'green' : 'amber'}>{q.level}</Badge>
              </div>
              <div className="mt-1 text-sm font-semibold text-slate-900">{q.question}</div>
              {q.imageUrl && (
                <img
                  src={fileUrl(q.imageUrl)}
                  alt="Question"
                  loading="lazy"
                  className="mt-2 max-h-28 rounded-lg border border-slate-200 bg-white object-contain"
                />
              )}
              <div className="mt-1 grid gap-x-4 text-xs text-slate-500 sm:grid-cols-2">
                {q.options.map((o) => (
                  <span key={o.id} className={o.id === q.correctAnswer ? 'font-bold text-emerald-700' : ''}>
                    {o.id}. {o.text} {o.id === q.correctAnswer && '✓'}
                  </span>
                ))}
              </div>
            </div>
            <div className="flex flex-col items-end gap-1">
              <button onClick={() => setEditing(q)} className="rounded-lg px-2.5 py-1 text-xs font-bold text-nurse-700 hover:bg-nurse-50">
                Edit
              </button>
              <ConfirmButton
                onConfirm={async () => {
                  await del(`/admin/questions/${q.id}`).catch((e) => toast(e.message, 'error'));
                  reload();
                }}
              />
            </div>
          </div>
        ))}
      </div>
      {editing && (
        <QuestionForm
          key={editing.id ?? editing._k ?? 'new'}
          testId={id}
          initial={editing}
          onClose={() => setEditing(null)}
          onSaved={(isNew) => {
            reload();
            // after adding, open an empty form for the next question
            setEditing(isNew ? { ...blank, _k: Date.now() } : null);
          }}
        />
      )}
      {importing && (
        <ImportBox
          testId={id}
          onClose={() => setImporting(false)}
          onDone={() => {
            setImporting(false);
            reload();
          }}
        />
      )}
    </>
  );
}
