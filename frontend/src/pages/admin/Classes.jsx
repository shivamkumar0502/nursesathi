import { useMemo, useState } from 'react';
import { Plus, Video, FileText, Upload, Trash2, ExternalLink, ImagePlus, Crown } from 'lucide-react';
import { useApi } from '../../lib/hooks';
import { post, put, del, uploadPdf, uploadImage, fileUrl, openFile, IMAGE_TYPES } from '../../lib/api';
import { Loader, ErrorBox, Empty } from '../../components/ui';
import { Modal, Field, Toggle, ConfirmButton, PageTitle, Badge, useToast } from '../../components/admin/ui';

const blank = {
  title: '',
  subject: '',
  chapter: '',
  instructor: '',
  type: 'recorded',
  status: 'recorded',
  videoUrl: '',
  pdfUrl: '',
  pdfPreviewUrl: '',
  pdfName: '',
  thumbnailUrl: '',
  description: '',
  scheduledAt: '',
  durationMinutes: 45,
  isFree: true,
  isPublished: true,
  sortOrder: 0,
  notifyUsers: false,
};

function ClassForm({ initial, onClose, onSaved }) {
  const toast = useToast();
  // customThumbnail = the image the admin uploaded (thumbnailUrl may be a YouTube fallback).
  const [f, setF] = useState({
    ...blank,
    ...initial,
    thumbnailUrl: initial.id ? initial.customThumbnail || '' : '',
    notifyUsers: initial.id ? false : true,
  });
  const [thumbBusy, setThumbBusy] = useState(false);
  const [err, setErr] = useState('');
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  const set = (k) => (e) => setF({ ...f, [k]: e?.target ? e.target.value : e });

  const onPickPdf = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') {
      setErr('Please choose a PDF file.');
      return;
    }
    setErr('');
    setUploading(true);
    try {
      const uploaded = await uploadPdf(file);
      setF((cur) => ({ ...cur, pdfUrl: uploaded.url, pdfPreviewUrl: uploaded.previewUrl || '', pdfName: uploaded.name }));
      toast('Class PDF uploaded');
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setUploading(false);
    }
  };

  const onPickThumb = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!IMAGE_TYPES.includes(file.type)) {
      setErr('Thumbnail must be a JPG, PNG or WebP image.');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setErr('Thumbnail must be 2 MB or smaller. Tip: 1280×720 JPG is ideal.');
      return;
    }
    setErr('');
    setThumbBusy(true);
    try {
      const uploaded = await uploadImage(file);
      setF((cur) => ({ ...cur, thumbnailUrl: uploaded.url }));
      toast('Thumbnail uploaded');
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setThumbBusy(false);
    }
  };

  const save = async (e) => {
    e.preventDefault();
    setErr('');
    setSaving(true);
    try {
      const body = {
        ...f,
        durationMinutes: Number(f.durationMinutes) || 0,
        sortOrder: Number(f.sortOrder) || 0,
      };
      if (f.id) await put(`/admin/classes/${f.id}`, body);
      else await post('/admin/classes', body);
      toast('Class saved');
      onSaved();
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title={f.id ? 'Edit video / live class' : 'New video / live class'} onClose={onClose} wide>
      <form onSubmit={save} className="space-y-3">
        {err && <ErrorBox message={err} />}
        <Field label="Class title *">
          <input
            className="input"
            required
            minLength={2}
            value={f.title}
            onChange={set('title')}
            placeholder="NORCET Fluid & Electrolyte Balance"
          />
        </Field>
        <div className="grid gap-3 sm:grid-cols-[220px_1fr]">
          <Field label="Thumbnail" hint="JPG, PNG or WebP, max 2 MB. 16:9 (1280×720) looks best.">
            <label className="group relative flex aspect-video w-full cursor-pointer items-center justify-center overflow-hidden rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 hover:border-nurse-500">
              {f.thumbnailUrl ? (
                <img src={fileUrl(f.thumbnailUrl)} alt="Thumbnail preview" className="h-full w-full object-cover" />
              ) : (
                <span className="flex flex-col items-center gap-1 text-[11px] font-bold text-slate-500">
                  <ImagePlus className="h-6 w-6 text-nurse-600" />
                  {thumbBusy ? 'Uploading…' : 'Upload thumbnail'}
                </span>
              )}
              {f.thumbnailUrl && (
                <span className="absolute inset-x-0 bottom-0 bg-black/60 py-1 text-center text-[10px] font-bold text-white opacity-0 transition group-hover:opacity-100">
                  {thumbBusy ? 'Uploading…' : 'Change image'}
                </span>
              )}
              <input type="file" accept={IMAGE_TYPES.join(',')} className="hidden" onChange={onPickThumb} disabled={thumbBusy} />
            </label>
            {f.thumbnailUrl ? (
              <button type="button" onClick={() => setF({ ...f, thumbnailUrl: '' })} className="mt-1 text-[11px] font-bold text-rose-600">
                Remove thumbnail
              </button>
            ) : (
              <div className="mt-1 text-[11px] text-slate-400">No image? Free YouTube videos use the YouTube thumbnail.</div>
            )}
          </Field>
          <div className="space-y-3">
            <Field label="Who can watch?">
              <div className="grid grid-cols-2 gap-2">
                {[
                  [true, 'Free', 'Any logged-in student'],
                  [false, 'Premium', 'Only Premium students'],
                ].map(([val, label, sub]) => (
                  <button
                    type="button"
                    key={label}
                    onClick={() => setF({ ...f, isFree: val })}
                    aria-pressed={f.isFree === val}
                    className={`rounded-xl border-2 p-2.5 text-left transition ${
                      f.isFree === val
                        ? val
                          ? 'border-emerald-500 bg-emerald-50'
                          : 'border-amber-500 bg-amber-50'
                        : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="flex items-center gap-1 text-sm font-black text-slate-900">
                      {!val && <Crown className="h-4 w-4 text-amber-600" />} {label}
                    </div>
                    <div className="text-[11px] text-slate-500">{sub}</div>
                  </button>
                ))}
              </div>
            </Field>
            {!f.isFree && (
              <p className="rounded-xl bg-amber-50 p-2.5 text-[11px] leading-relaxed text-amber-900">
                The video link is sent only to Premium students. For strong protection use an unlisted/private video, or a paid video host
                with signed links (see README).
              </p>
            )}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Subject">
            <input className="input" value={f.subject} onChange={set('subject')} placeholder="Medical-Surgical Nursing" />
          </Field>
          <Field label="Chapter / Unit">
            <input className="input" value={f.chapter} onChange={set('chapter')} placeholder="Fluid & Electrolytes" />
          </Field>
          <Field label="Faculty / Instructor">
            <input className="input" value={f.instructor} onChange={set('instructor')} placeholder="Dr. Sharma" />
          </Field>
        </div>

        <div className="grid gap-3 sm:grid-cols-4">
          <Field label="Class type">
            <select
              className="input"
              value={f.type}
              onChange={(e) => {
                const t = e.target.value;
                setF({ ...f, type: t, status: t === 'recorded' ? 'recorded' : f.status === 'recorded' ? 'upcoming' : f.status });
              }}
            >
              <option value="recorded">Recorded Video</option>
              <option value="live">Live Class</option>
            </select>
          </Field>
          <Field label="Status">
            <select className="input" value={f.status} onChange={set('status')}>
              <option value="recorded">Recorded</option>
              <option value="upcoming">Upcoming</option>
              <option value="live">Live Now</option>
            </select>
          </Field>
          <Field label="Duration (min)">
            <input type="number" min={0} className="input" value={f.durationMinutes} onChange={set('durationMinutes')} />
          </Field>
          <Field label="Order" hint="Smaller shows first">
            <input type="number" className="input" value={f.sortOrder} onChange={set('sortOrder')} />
          </Field>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Video / Live URL *" hint="YouTube, YouTube Live, Vimeo, Zoom or Google Meet link" className="sm:col-span-2">
            <input
              className="input"
              type="url"
              required
              value={f.videoUrl}
              onChange={set('videoUrl')}
              placeholder="https://www.youtube.com/watch?v=..."
            />
          </Field>
          <Field label="Schedule date & time" hint="Optional (for live/upcoming)">
            <input type="datetime-local" className="input" value={f.scheduledAt} onChange={set('scheduledAt')} />
          </Field>
        </div>

        <Field label="Class PDF / Slides (optional)" hint="Upload a PDF handout (max 25 MB) or paste a PDF link.">
          <div className="flex flex-wrap items-center gap-2">
            <label className="btn-light cursor-pointer px-3 py-2 text-xs">
              <Upload className="h-3.5 w-3.5" /> {uploading ? 'Uploading…' : f.pdfUrl ? 'Replace PDF' : 'Upload PDF'}
              <input type="file" accept="application/pdf,.pdf" className="hidden" onChange={onPickPdf} disabled={uploading} />
            </label>
            <input
              className="input min-w-[180px] flex-1"
              value={f.pdfUrl}
              onChange={(e) => setF({ ...f, pdfUrl: e.target.value, pdfPreviewUrl: '', pdfName: f.pdfName || 'class-notes.pdf' })}
              placeholder="Uploaded PDF path or https://..."
            />
            {f.pdfUrl && (
              <>
                <button type="button" onClick={() => openFile(f.pdfPreviewUrl || f.pdfUrl, { filename: f.pdfName || "class-notes.pdf" }).catch((e) => setErr(e.message))} className="btn-light px-2.5 py-2 text-xs" title="View PDF">
                  <ExternalLink className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setF({ ...f, pdfUrl: '', pdfPreviewUrl: '', pdfName: '' })}
                  className="rounded-xl p-2 text-rose-600 hover:bg-rose-50"
                  aria-label="Remove PDF"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </>
            )}
          </div>
          {f.pdfName && f.pdfUrl && <div className="mt-1 text-[11px] font-semibold text-emerald-700">Attached: {f.pdfName}</div>}
        </Field>

        <Field label="Description">
          <textarea
            className="input"
            rows={3}
            value={f.description}
            onChange={set('description')}
            placeholder="Topics covered in this class…"
          />
        </Field>

        <div className="flex flex-wrap gap-6 pt-1">
          <Toggle checked={f.isPublished} onChange={set('isPublished')} label="Show on site" />
          <Toggle checked={f.notifyUsers} onChange={set('notifyUsers')} label="Send notification to students" />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="btn-light">
            Cancel
          </button>
          <button disabled={saving || uploading || thumbBusy} className="btn-primary">
            {saving ? 'Saving…' : 'Save class'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

const BADGE_COLOR = { live: 'red', upcoming: 'amber', recorded: 'blue' };

export default function ClassesPage() {
  const toast = useToast();
  const { data, error, loading, reload } = useApi('/admin/classes');
  const [editing, setEditing] = useState(null);
  const [q, setQ] = useState('');

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (data?.classes || []).filter((c) => !s || [c.title, c.subject, c.chapter, c.instructor].join(' ').toLowerCase().includes(s));
  }, [data, q]);

  return (
    <>
      <PageTitle
        title="Video & Live Classes"
        sub="Add YouTube, Vimeo, or live meeting links with a thumbnail, optional class PDF, and Free or Premium access."
        action={
          <button onClick={() => setEditing(blank)} className="btn-primary">
            <Plus className="h-4 w-4" /> Add class
          </button>
        }
      />

      <div className="mb-4 max-w-sm">
        <input className="input" placeholder="Search by title, subject, chapter…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      {loading && <Loader />}
      {error && <ErrorBox message={error} onRetry={reload} />}
      {data && list.length === 0 && <Empty title="No classes yet" text="Click Add class to publish a video or live session." />}

      <div className="grid gap-3 md:grid-cols-2">
        {list.map((c) => (
          <div key={c.id} className="card flex items-start gap-3 p-4">
            <div className="flex aspect-video w-28 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-nurse-100 text-nurse-800">
              {c.thumbnailUrl ? (
                <img src={fileUrl(c.thumbnailUrl)} alt="" loading="lazy" className="h-full w-full object-cover" />
              ) : (
                <Video className="h-5 w-5" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap gap-1.5">
                <Badge color={BADGE_COLOR[c.status] || 'blue'}>{c.status}</Badge>
                {c.isFree ? <Badge color="green">Free</Badge> : <Badge color="amber">Premium</Badge>}
                {c.pdfUrl && (
                  <Badge color="green">
                    <FileText className="mr-0.5 inline h-2.5 w-2.5" /> PDF
                  </Badge>
                )}
                {!c.isPublished && <Badge>Hidden</Badge>}
              </div>
              <div className="mt-1 font-bold text-slate-900">{c.title}</div>
              <div className="text-xs text-slate-500">{[c.subject, c.chapter, c.instructor].filter(Boolean).join(' • ')}</div>
              <div className="mt-1 truncate text-[11px] text-nurse-700">{c.videoUrl}</div>
            </div>
            <div className="flex flex-col items-end gap-1">
              <button onClick={() => setEditing(c)} className="rounded-lg px-2.5 py-1 text-xs font-bold text-nurse-700 hover:bg-nurse-50">
                Edit
              </button>
              <ConfirmButton
                onConfirm={async () => {
                  await del(`/admin/classes/${c.id}`).catch((e) => toast(e.message, 'error'));
                  reload();
                }}
              />
            </div>
          </div>
        ))}
      </div>

      {editing && (
        <ClassForm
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
