import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Video, Radio, Calendar, Clock, FileText, ExternalLink, Lock, Play, Search, User, X, Crown } from 'lucide-react';
import { useTitle } from '../../lib/hooks';
import { fileUrl, get, openFile } from '../../lib/api';
import { ErrorBox, Empty, CardSkeleton } from '../../components/ui';
import { PremiumBadge, FreeBadge, PremiumModal } from '../../components/Premium';

function getEmbedUrl(url) {
  if (!url) return '';
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^www\./, '');
    if (host === 'youtu.be') {
      const id = u.pathname.slice(1).split('/')[0];
      return id ? `https://www.youtube.com/embed/${id}?autoplay=1&rel=0` : '';
    }
    if (host === 'youtube.com' || host === 'm.youtube.com') {
      if (u.pathname.startsWith('/embed/')) return url;
      if (u.pathname.startsWith('/live/')) {
        const id = u.pathname.split('/')[2];
        return id ? `https://www.youtube.com/embed/${id}?autoplay=1&rel=0` : '';
      }
      const id = u.searchParams.get('v');
      return id ? `https://www.youtube.com/embed/${id}?autoplay=1&rel=0` : '';
    }
    if (host === 'vimeo.com') {
      const id = u.pathname.split('/').filter(Boolean)[0];
      return /^\d+$/.test(id || '') ? `https://player.vimeo.com/video/${id}?autoplay=1` : '';
    }
  } catch {
    /* not a valid URL */
  }
  return '';
}

function formatSchedule(val) {
  if (!val) return '';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return val;
  return d.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

function PlayerModal({ cls, onClose }) {
  const embed = getEmbedUrl(cls.videoUrl);
  const [fileError, setFileError] = useState('');
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  return (
    <div
      className="animate-fade fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-3 sm:p-6"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={cls.title}
        className="w-full max-w-4xl overflow-hidden rounded-2xl bg-white shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
          <div className="min-w-0 pr-2">
            {(cls.subject || cls.chapter) && (
              <div className="truncate text-[10px] font-bold uppercase tracking-wide text-nurse-600">
                {[cls.subject, cls.chapter].filter(Boolean).join(' • ')}
              </div>
            )}
            <h2 className="truncate text-sm font-black text-slate-900 sm:text-base">{cls.title}</h2>
          </div>
          <button onClick={onClose} className="rounded-full p-2 text-slate-400 hover:bg-slate-100" aria-label="Close player">
            <X className="h-5 w-5" />
          </button>
        </div>

        {embed ? (
          <div className="aspect-video w-full bg-black">
            <iframe
              src={embed}
              title={cls.title}
              className="h-full w-full"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          </div>
        ) : (
          <div className="bg-slate-900 p-8 text-center text-white">
            <Video className="mx-auto h-10 w-10 text-amber-400" />
            <p className="mt-2 text-sm font-bold">This class opens in an external meeting/player window.</p>
            <a href={cls.videoUrl} target="_blank" rel="noreferrer" className="btn-primary mt-4 inline-flex">
              <ExternalLink className="h-4 w-4" /> Open Class Link
            </a>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 px-4 py-3 text-xs">
          <div className="min-w-0 flex-1 text-slate-600">{cls.description || 'Watch carefully and revise the attached class notes.'}</div>
          <div className="flex shrink-0 flex-wrap gap-2">
            {cls.pdfUrl && (
              <button type="button" onClick={() => {
                  setFileError('');
                  openFile(cls.pdfUrl, { filename: cls.pdfName || 'class-notes.pdf' }).catch((e) => setFileError(e.message));
                }} className="btn-light px-3 py-2 text-xs">
                <FileText className="h-3.5 w-3.5 text-rose-600" /> Class PDF
              </button>
            )}
            <a href={cls.videoUrl} target="_blank" rel="noreferrer" className="btn-light px-3 py-2 text-xs">
              <ExternalLink className="h-3.5 w-3.5" /> Open directly
            </a>
          </div>
        </div>
        {fileError && <p className="bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-700">{fileError}</p>}
      </div>
    </div>
  );
}

const STATUS_BADGE = {
  live: { label: 'Live Now', cls: 'animate-pulse bg-red-600 text-white' },
  upcoming: { label: 'Upcoming', cls: 'bg-amber-100 text-amber-800' },
  recorded: { label: 'Recorded', cls: 'bg-nurse-100 text-nurse-800' },
};

export default function Classes() {
  const [filter, setFilter] = useState('all');
  const [subject, setSubject] = useState('All');
  const [term, setTerm] = useState('');
  const [access, setAccess] = useState('all');
  const [playing, setPlaying] = useState(null);
  const [premiumFor, setPremiumFor] = useState(null);
  useTitle('Video & Live Classes');

  const [debounced, setDebounced] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setDebounced(term.trim()), 300);
    return () => clearTimeout(t);
  }, [term]);

  // Classes load 24 at a time from the server (filters run on the server too).
  const PAGE_SIZE = 24;
  const [state, setState] = useState({ items: [], page: 0, hasMore: false, total: 0, subjects: [], hasPremium: false });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [fileError, setFileError] = useState('');
  const ctrl = useRef(null);
  const query = new URLSearchParams({
    view: filter === 'all' ? '' : filter,
    subject,
    access: access === 'all' ? '' : access,
    q: debounced,
  }).toString();

  const load = useCallback(
    async (page) => {
      ctrl.current?.abort();
      const c = new AbortController();
      ctrl.current = c;
      setLoading(true);
      setError('');
      try {
        const d = await get(`/classes?${query}&page=${page}&limit=${PAGE_SIZE}`, { signal: c.signal });
        setState((cur) => ({
          items: page === 1 ? d.classes : [...cur.items, ...d.classes],
          page,
          hasMore: d.hasMore,
          total: d.total,
          subjects: d.subjects || [],
          hasPremium: Boolean(d.hasPremium),
        }));
        setLoading(false);
      } catch (e) {
        if (e.name !== 'AbortError') {
          setError(e.message);
          setLoading(false);
        }
      }
    },
    [query]
  );

  useEffect(() => {
    load(1);
    return () => ctrl.current?.abort();
  }, [load]);

  const list = state.items;
  const subjects = ['All', ...state.subjects];
  const hasPremium = state.hasPremium;
  const firstLoad = loading && state.page === 0;

  return (
    <div className="page">
      <div className="rounded-3xl bg-gradient-to-r from-nurse-900 to-nurse-800 p-4 text-white shadow-md md:flex md:items-center md:justify-between md:gap-6 md:p-6">
        <div className="flex items-center space-x-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-amber-400 font-black text-nurse-950">
            <Video className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-base font-black md:text-xl">Video & Live Classes</h1>
            <p className="text-[11px] text-nurse-200">Subject-wise recorded lectures, live sessions and class PDFs</p>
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
        <div className="flex flex-wrap gap-1.5 text-xs font-bold">
          {[
            ['all', 'All Classes'],
            ['live', 'Live & Upcoming'],
            ['recorded', 'Recorded'],
          ].map(([k, label]) => (
            <button
              key={k}
              onClick={() => setFilter(k)}
              aria-pressed={filter === k}
              className={`seg flex-initial px-3.5 ${filter === k ? 'border-nurse-800 bg-nurse-800 text-white' : 'border-slate-200 bg-white text-slate-600'}`}
            >
              {label}
            </button>
          ))}
        </div>
        {(subjects.length > 1 || hasPremium) && (
          <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5 text-xs">
            {hasPremium && (
              <>
                {[
                  ['free', 'Free'],
                  ['premium', '👑 Premium'],
                ].map(([k, label]) => (
                  <button
                    key={k}
                    onClick={() => setAccess(access === k ? 'all' : k)}
                    aria-pressed={access === k}
                    className={`shrink-0 rounded-full border px-3 py-1.5 font-bold transition ${
                      access === k
                        ? k === 'premium'
                          ? 'border-amber-500 bg-amber-400 text-amber-950'
                          : 'border-emerald-600 bg-emerald-100 text-emerald-800'
                        : 'border-slate-200 bg-white text-slate-600'
                    }`}
                  >
                    {label}
                  </button>
                ))}
                {subjects.length > 1 && <span className="mx-0.5 w-px shrink-0 bg-slate-300" aria-hidden="true" />}
              </>
            )}
            {subjects.length > 1 &&
              subjects.map((sub) => (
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

      {fileError && (
        <p role="alert" className="mb-3 rounded-xl bg-rose-50 p-3 text-xs font-semibold text-rose-700">{fileError}</p>
      )}
      {error && <ErrorBox message={error} onRetry={() => load(state.page > 1 ? state.page + 1 : 1)} />}
      {firstLoad && (
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          <CardSkeleton count={3} className="h-44" />
        </div>
      )}
      {!loading && !error && list.length === 0 && <Empty title="No classes found" text="Try another filter or search term." />}

      <div className="grid gap-3 md:grid-cols-2 md:gap-4 lg:grid-cols-3">
        {list.map((c) => {
          const badge = STATUS_BADGE[c.status] || STATUS_BADGE.recorded;
          const isEmbed = Boolean(getEmbedUrl(c.videoUrl));
          return (
            <article key={c.id} className="card flex flex-col overflow-hidden transition hover:shadow-md">
              <button
                type="button"
                onClick={() => (c.lockReason === 'premium' ? setPremiumFor(c) : !c.locked && isEmbed ? setPlaying(c) : null)}
                className="group relative block aspect-video w-full overflow-hidden bg-gradient-to-br from-nurse-900 to-nurse-700 text-left"
                aria-label={c.locked ? `${c.title} (locked)` : `Play ${c.title}`}
                tabIndex={c.lockReason === 'login' || (!c.locked && !isEmbed) ? -1 : 0}
              >
                {c.thumbnailUrl ? (
                  <img
                    src={fileUrl(c.thumbnailUrl)}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    className={`h-full w-full object-cover transition duration-300 group-hover:scale-[1.03] ${c.locked ? 'brightness-[0.6]' : ''}`}
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                  />
                ) : (
                  <div className="flex h-full w-full flex-col items-center justify-center gap-1 px-4 text-center text-white/90">
                    <Video className="h-8 w-8 text-amber-400" />
                    <span className="line-clamp-2 text-xs font-bold">{c.subject || c.title}</span>
                  </div>
                )}
                <div className="absolute left-2 top-2 flex flex-wrap gap-1">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase shadow ${badge.cls}`}
                  >
                    {c.status === 'live' && <Radio className="h-3 w-3" />}
                    {badge.label}
                  </span>
                </div>
                <div className="absolute right-2 top-2">
                  {c.isFree ? <FreeBadge className="shadow" /> : <PremiumBadge className="shadow" />}
                </div>
                {c.durationMinutes > 0 && (
                  <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-md bg-black/70 px-1.5 py-0.5 text-[10px] font-bold text-white">
                    <Clock className="h-3 w-3" /> {c.durationMinutes} min
                  </span>
                )}
                <span className="absolute inset-0 flex items-center justify-center">
                  {c.locked ? (
                    <span className="flex h-12 w-12 items-center justify-center rounded-full bg-black/55 text-white">
                      <Lock className="h-5 w-5" />
                    </span>
                  ) : (
                    isEmbed && (
                      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-white/90 text-nurse-800 opacity-90 shadow-lg transition group-hover:scale-110">
                        <Play className="ml-0.5 h-5 w-5 fill-current" />
                      </span>
                    )
                  )}
                </span>
              </button>

              <div className="flex flex-1 flex-col justify-between p-4">
                <div>
                  {(c.subject || c.chapter) && (
                    <div className="text-[10px] font-bold uppercase tracking-wide text-nurse-600">
                      {[c.subject, c.chapter].filter(Boolean).join(' • ')}
                    </div>
                  )}
                  <h3 className="mt-0.5 text-sm font-black leading-snug text-slate-900">{c.title}</h3>

                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                    {c.instructor && (
                      <span className="inline-flex items-center gap-1">
                        <User className="h-3 w-3" /> {c.instructor}
                      </span>
                    )}
                    {c.scheduledAt && (
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3 w-3" /> {formatSchedule(c.scheduledAt)}
                      </span>
                    )}
                    {c.hasPdf && (
                      <span className="inline-flex items-center gap-1">
                        <FileText className="h-3 w-3 text-rose-500" /> Class PDF
                      </span>
                    )}
                  </div>

                  {c.description && <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-slate-600">{c.description}</p>}
                </div>

                <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                  {c.lockReason === 'login' ? (
                    <Link to="/login" state={{ from: '/classes' }} className="btn-primary flex-1 py-2 text-xs">
                      <Lock className="h-3.5 w-3.5" /> Log in to watch
                    </Link>
                  ) : c.lockReason === 'premium' ? (
                    <button
                      onClick={() => setPremiumFor(c)}
                      className="btn-primary flex-1 bg-amber-500 py-2 text-xs text-amber-950 hover:bg-amber-400"
                    >
                      <Crown className="h-3.5 w-3.5" /> Unlock with Premium
                    </button>
                  ) : (
                    <>
                      {isEmbed ? (
                        <button onClick={() => setPlaying(c)} className="btn-primary flex-1 py-2 text-xs">
                          <Play className="h-3.5 w-3.5" /> {c.status === 'live' ? 'Watch Live' : 'Watch Class'}
                        </button>
                      ) : (
                        <a href={c.videoUrl} target="_blank" rel="noreferrer" className="btn-primary flex-1 py-2 text-xs">
                          <ExternalLink className="h-3.5 w-3.5" /> {c.type === 'live' ? 'Join Live' : 'Open Class'}
                        </a>
                      )}
                      {c.pdfUrl && (
                        <button type="button" onClick={() => {
                            setFileError('');
                            openFile(c.pdfUrl, { filename: c.pdfName || 'class-notes.pdf' }).catch((e) => setFileError(e.message));
                          }} className="btn-light px-3 py-2 text-xs">
                          <FileText className="h-3.5 w-3.5 text-rose-600" /> PDF
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {state.hasMore && (
        <div className="flex flex-col items-center gap-1 pt-1">
          <button onClick={() => load(state.page + 1)} disabled={loading} className="btn-light px-6">
            {loading ? 'Loading…' : 'Load more classes'}
          </button>
          <span className="text-[11px] text-slate-400">
            Showing {list.length} of {state.total}
          </span>
        </div>
      )}

      {playing && <PlayerModal cls={playing} onClose={() => setPlaying(null)} />}
      {premiumFor && <PremiumModal itemTitle={premiumFor.title} onClose={() => setPremiumFor(null)} />}
    </div>
  );
}
