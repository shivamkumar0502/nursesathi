import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  BookOpen,
  Search,
  Stethoscope,
  Lightbulb,
  ChevronDown,
  FolderOpen,
  FileText,
  Download,
  ExternalLink,
  Lock,
  Crown,
} from 'lucide-react';
import { useApi, useTitle } from '../../lib/hooks';
import { openFile } from '../../lib/api';
import { ErrorBox, Empty, CardSkeleton } from '../../components/ui';
import { PremiumBadge, PremiumModal } from '../../components/Premium';

function formatBytes(bytes) {
  if (!bytes) return '';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function Notes() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') || 'all';
  const [subject, setSubject] = useState('All');
  const [term, setTerm] = useState('');
  const [debounced, setDebounced] = useState('');
  const [openChapter, setOpenChapter] = useState('');
  const [openId, setOpenId] = useState(null);
  const [premiumFor, setPremiumFor] = useState(null);
  const [fileError, setFileError] = useState('');
  useTitle('Study Notes');

  useEffect(() => {
    const t = setTimeout(() => setDebounced(term.trim()), 300);
    return () => clearTimeout(t);
  }, [term]);

  const { data, error, loading, reload } = useApi(`/notes?category=${tab}&q=${encodeURIComponent(debounced)}`);

  const subjects = useMemo(() => {
    const set = new Set((data?.notes || []).map((n) => n.subject).filter(Boolean));
    return ['All', ...Array.from(set)];
  }, [data]);

  // Group notes into Subject -> Chapter -> Topics for clear navigation.
  const grouped = useMemo(() => {
    const bySubject = new Map();
    for (const n of data?.notes || []) {
      const sub = n.subject || 'General Nursing';
      if (subject !== 'All' && sub !== subject) continue;
      const chap = n.chapter || 'General Topics';
      if (!bySubject.has(sub)) bySubject.set(sub, new Map());
      const chapMap = bySubject.get(sub);
      if (!chapMap.has(chap)) chapMap.set(chap, []);
      chapMap.get(chap).push(n);
    }
    return Array.from(bySubject.entries()).map(([subName, chapMap]) => ({
      subject: subName,
      chapters: Array.from(chapMap.entries()).map(([chapName, topics]) => ({
        key: `${subName}::${chapName}`,
        chapter: chapName,
        topics,
        pdfCount: topics.filter((t) => t.hasPdf).length,
      })),
    }));
  }, [data, subject]);

  // Open the first chapter automatically once data loads (when none is selected yet).
  useEffect(() => {
    if (!openChapter && grouped.length > 0 && grouped[0].chapters.length > 0) {
      setOpenChapter(grouped[0].chapters[0].key);
    }
  }, [grouped, openChapter]);

  const tabs = [
    ['all', 'All Notes'],
    ['clinical', 'Clinical Tips'],
    ['exam', 'Exam Tips'],
  ];

  return (
    <div className="page">
      <div className="rounded-3xl bg-gradient-to-r from-nurse-900 to-nurse-800 p-4 text-white shadow-md md:flex md:items-center md:justify-between md:gap-6 md:p-6">
        <div className="flex items-center space-x-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-amber-400 font-black text-nurse-950">
            <BookOpen className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-base font-black md:text-xl">Study Notes & Chapter PDFs</h1>
            <p className="text-[11px] text-nurse-200">Subject & chapter-wise topics, PDF downloads and key points</p>
          </div>
        </div>
        <div className="relative mt-3 md:mt-0 md:w-80">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            placeholder="Search subject, chapter or topic…"
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            className="w-full rounded-xl border border-nurse-700/60 bg-nurse-950/70 py-2.5 pl-9 pr-3 text-base text-white placeholder-nurse-300/60 focus:border-amber-400 focus:outline-none sm:text-xs"
          />
        </div>
      </div>

      <div className="sticky top-[calc(env(safe-area-inset-top)+3.75rem)] z-20 -mx-4 space-y-2 bg-slate-100/95 px-4 py-2 backdrop-blur md:static md:mx-0 md:bg-transparent md:p-0 md:backdrop-blur-none">
        <div className="flex space-x-1.5 text-xs font-bold md:max-w-md">
          {tabs.map(([k, label]) => (
            <button
              key={k}
              onClick={() => setParams(k === 'all' ? {} : { tab: k }, { replace: true })}
              aria-pressed={tab === k}
              className={`seg ${tab === k ? 'border-nurse-800 bg-nurse-800 text-white' : 'border-slate-200 bg-white text-slate-600'}`}
            >
              {label}
            </button>
          ))}
        </div>
        {subjects.length > 1 && (
          <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5 text-xs">
            {subjects.map((sub) => (
              <button
                key={sub}
                onClick={() => setSubject(sub)}
                className={`shrink-0 rounded-full border px-3 py-1.5 font-semibold transition ${
                  subject === sub ? 'border-nurse-700 bg-nurse-100 text-nurse-900' : 'border-slate-200 bg-white text-slate-600'
                }`}
              >
                {sub}
              </button>
            ))}
          </div>
        )}
      </div>

      {error && <ErrorBox message={error} onRetry={reload} />}
      {fileError && <ErrorBox message={fileError} />}
      {loading && !data && <CardSkeleton count={4} className="h-24" />}
      {data && grouped.length === 0 && <Empty title="No notes found" text="Try another word, subject, or tab." />}

      <div className="space-y-6">
        {grouped.map((group) => (
          <section key={group.subject} className="space-y-3">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-sm font-black uppercase tracking-wide text-nurse-900">{group.subject}</h2>
              <span className="text-[11px] font-semibold text-slate-500">
                {group.chapters.length} {group.chapters.length === 1 ? 'chapter' : 'chapters'}
              </span>
            </div>

            <div className="space-y-3">
              {group.chapters.map((ch) => {
                const chapterOpen = Boolean(debounced) || openChapter === ch.key;
                return (
                  <div key={ch.key} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                    <button
                      onClick={() => setOpenChapter(chapterOpen && !debounced ? '' : ch.key)}
                      aria-expanded={chapterOpen}
                      className="flex w-full items-center gap-3 bg-slate-50/70 px-4 py-3 text-left hover:bg-slate-50"
                    >
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-nurse-100 text-nurse-800">
                        <FolderOpen className="h-4 w-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-black text-slate-900">{ch.chapter}</div>
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                          <span>
                            {ch.topics.length} {ch.topics.length === 1 ? 'topic' : 'topics'}
                          </span>
                          {ch.pdfCount > 0 && (
                            <span className="inline-flex items-center gap-0.5 rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                              <FileText className="h-3 w-3" /> {ch.pdfCount} PDF{ch.pdfCount > 1 ? 's' : ''}
                            </span>
                          )}
                        </div>
                      </div>
                      <ChevronDown className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${chapterOpen ? 'rotate-180' : ''}`} />
                    </button>

                    {chapterOpen && (
                      <div className="divide-y divide-slate-100 border-t border-slate-100">
                        {ch.topics.map((n) => {
                          const open = Boolean(debounced) || openId === n.id || ch.topics.length === 1;
                          const isExam = n.category === 'exam';
                          return (
                            <div key={n.id} className="bg-white">
                              <button
                                onClick={() => setOpenId(openId === n.id ? null : n.id)}
                                aria-expanded={open}
                                className="flex w-full items-start gap-3 p-4 text-left active:bg-slate-50"
                              >
                                <div
                                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${isExam ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'}`}
                                >
                                  {isExam ? <Lightbulb className="h-4 w-4" /> : <Stethoscope className="h-4 w-4" />}
                                </div>
                                <div className="min-w-0 flex-1">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="text-sm font-bold leading-snug text-slate-900">{n.title}</span>
                                    {n.locked && <PremiumBadge />}
                                    {n.hasPdf && (
                                      <span className="inline-flex items-center gap-0.5 rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                                        <FileText className="h-3 w-3" /> PDF
                                      </span>
                                    )}
                                  </div>
                                  {!open && n.content && <p className="mt-1 line-clamp-2 text-xs text-slate-500">{n.content}</p>}
                                </div>
                                <ChevronDown
                                  className={`mt-1 h-4 w-4 shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`}
                                />
                              </button>

                              {open && n.locked && (
                                <div className="px-4 pb-4 pl-14">
                                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-3">
                                    <div className="flex items-center gap-2 text-xs font-semibold text-amber-900">
                                      <Lock className="h-4 w-4" />
                                      {n.lockReason === 'login'
                                        ? 'Log in to read these Premium notes.'
                                        : 'These notes are for Premium students.'}
                                    </div>
                                    {n.lockReason === 'login' ? (
                                      <Link to="/login" state={{ from: '/notes' }} className="btn-primary px-3 py-1.5 text-xs">
                                        Log in
                                      </Link>
                                    ) : (
                                      <button
                                        onClick={() => setPremiumFor(n)}
                                        className="btn-primary bg-amber-500 px-3 py-1.5 text-xs text-amber-950 hover:bg-amber-400"
                                      >
                                        <Crown className="h-3.5 w-3.5" /> Unlock
                                      </button>
                                    )}
                                  </div>
                                </div>
                              )}
                              {open && !n.locked && (
                                <div className="space-y-3 px-4 pb-4 pl-14">
                                  {n.content && (
                                    <div
                                      className={`whitespace-pre-line rounded-r-2xl border-l-4 p-3 text-xs font-medium leading-relaxed ${isExam ? 'border-amber-500 bg-amber-50 text-amber-950' : 'border-emerald-600 bg-emerald-50 text-emerald-950'}`}
                                    >
                                      {n.content}
                                    </div>
                                  )}
                                  {n.keyPoints.length > 0 && (
                                    <ul className="space-y-1.5 rounded-2xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-800">
                                      {n.keyPoints.map((k, i) => (
                                        <li key={i} className="flex gap-2">
                                          <span className="font-black text-nurse-600">•</span>
                                          <span className="leading-relaxed">{k}</span>
                                        </li>
                                      ))}
                                    </ul>
                                  )}
                                  {n.pdfUrl && (
                                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-rose-200/70 bg-rose-50/50 px-3 py-2.5">
                                      <div className="flex min-w-0 items-center gap-2 text-xs">
                                        <FileText className="h-4 w-4 shrink-0 text-rose-600" />
                                        <span className="truncate font-bold text-slate-800">{n.pdfName || 'Study Notes.pdf'}</span>
                                        {n.pdfSize > 0 && (
                                          <span className="shrink-0 text-[11px] text-slate-500">({formatBytes(n.pdfSize)})</span>
                                        )}
                                      </div>
                                      <div className="flex shrink-0 gap-2">
                                        <button type="button" onClick={() => openFile(n.pdfUrl, { filename: n.pdfName || "notes.pdf" }).catch((e) => setFileError(e.message))} className="btn-light px-3 py-1.5 text-xs">
                                          <ExternalLink className="h-3.5 w-3.5" /> View
                                        </button>
                                        <button type="button" onClick={() => openFile(n.pdfUrl, { download: true, filename: n.pdfName || "notes.pdf" }).catch((e) => setFileError(e.message))} className="btn-primary px-3 py-1.5 text-xs">
                                          <Download className="h-3.5 w-3.5" /> Download
                                        </button>
                                      </div>
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        ))}
      </div>
      {premiumFor && <PremiumModal itemTitle={premiumFor.title} onClose={() => setPremiumFor(null)} />}
    </div>
  );
}
