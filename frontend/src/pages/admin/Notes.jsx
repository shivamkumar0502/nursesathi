import { useMemo, useState } from 'react';
import { Plus, Upload, FileText, Trash2, ExternalLink } from 'lucide-react';
import { useApi } from '../../lib/hooks';
import { post, put, del, uploadPdf, openFile } from '../../lib/api';
import { Loader, ErrorBox, Empty } from '../../components/ui';
import { Modal, Field, Toggle, LinesInput, ConfirmButton, PageTitle, Badge, useToast } from '../../components/admin/ui';

const blank = {
  title: '',
  subject: '',
  chapter: '',
  category: 'clinical',
  content: '',
  keyPoints: [],
  pdfUrl: '',
  pdfPreviewUrl: '',
  pdfName: '',
  pdfSize: 0,
  isFree: true,
  isPublished: true,
  sortOrder: 0,
};

function formatBytes(bytes) {
  if (!bytes) return '';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function NoteForm({ initial, onClose, onSaved }) {
  const toast = useToast();
  const [f, setF] = useState({ ...blank, ...initial });
  const [err, setErr] = useState('');
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  const set = (k) => (e) => setF({ ...f, [k]: e?.target ? e.target.value : e });

  const onPickPdf = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') {
      setErr('Please select a PDF file.');
      return;
    }
    setErr('');
    setUploading(true);
    try {
      const uploaded = await uploadPdf(file);
      setF((cur) => ({ ...cur, pdfUrl: uploaded.url, pdfPreviewUrl: uploaded.previewUrl || '', pdfName: uploaded.name, pdfSize: uploaded.size }));
      toast('PDF uploaded');
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setUploading(false);
    }
  };

  const save = async (e) => {
    e.preventDefault();
    setErr('');
    if (!f.content.trim() && !f.pdfUrl.trim()) {
      setErr('Add note text or upload a PDF file.');
      return;
    }
    setSaving(true);
    try {
      const body = { ...f, sortOrder: Number(f.sortOrder) || 0, pdfSize: Number(f.pdfSize) || 0 };
      if (f.id) await put(`/admin/notes/${f.id}`, body);
      else await post('/admin/notes', body);
      toast('Note saved');
      onSaved();
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title={f.id ? 'Edit topic / note' : 'New topic / note'} onClose={onClose} wide>
      <form onSubmit={save} className="space-y-3">
        {err && <ErrorBox message={err} />}
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Subject *">
            <input className="input" required value={f.subject} onChange={set('subject')} placeholder="Pharmacology" />
          </Field>
          <Field label="Chapter *">
            <input className="input" required value={f.chapter} onChange={set('chapter')} placeholder="Cardiovascular Drugs" />
          </Field>
          <Field label="Topic Title *">
            <input className="input" required minLength={2} value={f.title} onChange={set('title')} placeholder="Digoxin & Antidotes" />
          </Field>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Type">
            <select className="input" value={f.category} onChange={set('category')}>
              <option value="clinical">Clinical tip</option>
              <option value="exam">Exam tip</option>
            </select>
          </Field>
          <Field label="Order" hint="Smaller number shows first">
            <input type="number" className="input" value={f.sortOrder} onChange={set('sortOrder')} />
          </Field>
          <div className="flex flex-col justify-end gap-2 pb-2">
            <Toggle checked={f.isPublished} onChange={set('isPublished')} label="Show on site" />
            <Toggle checked={!f.isFree} onChange={(v) => setF({ ...f, isFree: !v })} label="Premium only" />
          </div>
        </div>

        <Field label="Study PDF (optional)" hint="Upload a chapter/topic PDF (max 25 MB) or paste an external PDF URL.">
          <div className="flex flex-wrap items-center gap-2">
            <label className="btn-light cursor-pointer px-3 py-2 text-xs">
              <Upload className="h-3.5 w-3.5" /> {uploading ? 'Uploading…' : f.pdfUrl ? 'Replace PDF' : 'Upload PDF'}
              <input type="file" accept="application/pdf,.pdf" className="hidden" onChange={onPickPdf} disabled={uploading} />
            </label>
            <input
              className="input min-w-[180px] flex-1"
              value={f.pdfUrl}
              onChange={(e) => setF({ ...f, pdfUrl: e.target.value, pdfPreviewUrl: '', pdfName: f.pdfName || 'study-notes.pdf' })}
              placeholder="Uploaded PDF path or https://..."
            />
            {f.pdfUrl && (
              <>
                <button type="button" onClick={() => openFile(f.pdfPreviewUrl || f.pdfUrl, { filename: f.pdfName || "notes.pdf" }).catch((e) => setErr(e.message))} className="btn-light px-2.5 py-2 text-xs" title="View PDF">
                  <ExternalLink className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setF({ ...f, pdfUrl: '', pdfPreviewUrl: '', pdfName: '', pdfSize: 0 })}
                  className="rounded-xl p-2 text-rose-600 hover:bg-rose-50"
                  aria-label="Remove PDF"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </>
            )}
          </div>
          {f.pdfUrl && (
            <div className="mt-1 text-[11px] font-semibold text-emerald-700">
              Attached: {f.pdfName || 'study-notes.pdf'} {f.pdfSize > 0 ? `(${formatBytes(f.pdfSize)})` : ''}
            </div>
          )}
        </Field>

        <Field label="Note text" hint="Optional if a PDF is attached">
          <textarea
            className="input"
            rows={5}
            value={f.content}
            onChange={set('content')}
            placeholder="Summary, clinical points or explanation…"
          />
        </Field>
        <Field label="Key points" hint="One point per line">
          <LinesInput value={f.keyPoints} onChange={set('keyPoints')} rows={4} />
        </Field>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="btn-light">
            Cancel
          </button>
          <button disabled={saving || uploading} className="btn-primary">
            {saving ? 'Saving…' : 'Save note'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export default function NotesPage() {
  const toast = useToast();
  const { data, error, loading, reload } = useApi('/admin/notes');
  const [editing, setEditing] = useState(null);
  const [q, setQ] = useState('');

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (data?.notes || []).filter((n) => !s || [n.title, n.subject, n.chapter, n.content].join(' ').toLowerCase().includes(s));
  }, [data, q]);

  return (
    <>
      <PageTitle
        title="Study Notes & Chapter PDFs"
        sub="Organize notes by Subject → Chapter → Topic and upload PDFs."
        action={
          <button onClick={() => setEditing(blank)} className="btn-primary">
            <Plus className="h-4 w-4" /> Add topic / note
          </button>
        }
      />

      <div className="mb-4 max-w-sm">
        <input className="input" placeholder="Search subject, chapter or topic…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      {loading && <Loader />}
      {error && <ErrorBox message={error} onRetry={reload} />}
      {data && list.length === 0 && <Empty title="No notes yet" />}
      <div className="grid gap-2 md:grid-cols-2">
        {list.map((n) => (
          <div key={n.id} className="card flex items-start gap-3 p-4">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap gap-1.5">
                <Badge color={n.category === 'exam' ? 'amber' : 'green'}>{n.category === 'exam' ? 'Exam tip' : 'Clinical'}</Badge>
                {n.pdfUrl && (
                  <Badge color="red">
                    <FileText className="mr-0.5 inline h-2.5 w-2.5" /> PDF
                  </Badge>
                )}
                {!n.isPublished && <Badge>Hidden</Badge>}
                {n.isFree === false && <Badge color="amber">Premium</Badge>}
              </div>
              <div className="mt-1 font-bold text-slate-900">{n.title}</div>
              <div className="text-xs font-medium text-nurse-700">{[n.subject, n.chapter].filter(Boolean).join(' → ')}</div>
              {n.content && <p className="mt-1 line-clamp-2 text-xs text-slate-600">{n.content}</p>}
              {n.pdfUrl && (
                <button
                  type="button"
                  onClick={() => openFile(n.pdfPreviewUrl || n.pdfUrl, { filename: n.pdfName || "notes.pdf" }).catch((e) => toast(e.message, "error"))}
                  className="mt-1 inline-flex items-center gap-1 text-[11px] font-bold text-rose-700 hover:underline"
                >
                  <FileText className="h-3 w-3" /> {n.pdfName || 'View PDF'}
                </button>
              )}
            </div>
            <div className="flex flex-col items-end gap-1">
              <button onClick={() => setEditing(n)} className="rounded-lg px-2.5 py-1 text-xs font-bold text-nurse-700 hover:bg-nurse-50">
                Edit
              </button>
              <ConfirmButton
                onConfirm={async () => {
                  await del(`/admin/notes/${n.id}`).catch((e) => toast(e.message, 'error'));
                  reload();
                }}
              />
            </div>
          </div>
        ))}
      </div>
      {editing && (
        <NoteForm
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
