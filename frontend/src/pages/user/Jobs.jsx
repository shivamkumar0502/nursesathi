import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Briefcase, Search, ArrowLeft, Calendar, MapPin, Users, GraduationCap, Wallet, ExternalLink, Share2 } from 'lucide-react';
import { useApi, useTitle } from '../../lib/hooks';
import { formatDate } from '../../lib/format';
import JobCard, { DeadlineBadge } from '../../components/JobCard';
import { Loader, ErrorBox, Empty, CardSkeleton } from '../../components/ui';

export function Jobs() {
  const [status, setStatus] = useState('open');
  const [term, setTerm] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [items, setItems] = useState([]);
  useTitle('Job Alerts');

  useEffect(() => {
    const t = setTimeout(() => setQ(term.trim()), 300);
    return () => clearTimeout(t);
  }, [term]);
  useEffect(() => {
    setPage(1);
  }, [status, q]);

  const { data, error, loading, reload } = useApi(`/jobs?status=${status}&q=${encodeURIComponent(q)}&page=${page}&limit=10`);

  useEffect(() => {
    if (!data) return;
    setItems((prev) => (page === 1 ? data.jobs : [...prev, ...data.jobs.filter((j) => !prev.some((p) => p.id === j.id))]));
  }, [data, page]);

  const hasMore = data && page * data.limit < data.total;

  return (
    <div className="page">
      <div className="rounded-3xl bg-gradient-to-r from-nurse-900 to-nurse-800 p-4 text-white shadow-md md:flex md:items-center md:justify-between md:gap-6 md:p-6">
        <div className="flex items-center space-x-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-amber-400 text-nurse-950">
            <Briefcase className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-base font-black md:text-xl">Nursing Job Alerts</h1>
            <p className="text-[11px] text-nurse-200">Latest vacancies with dates and official links</p>
          </div>
        </div>
        <div className="relative mt-3 md:mt-0 md:w-80">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            placeholder="Search jobs or places…"
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            className="w-full rounded-xl border border-nurse-700/60 bg-nurse-950/70 py-2.5 pl-9 pr-3 text-base text-white placeholder-nurse-300/60 focus:border-amber-400 focus:outline-none sm:text-xs"
          />
        </div>
      </div>

      <div className="sticky top-[calc(env(safe-area-inset-top)+3.75rem)] z-20 -mx-4 space-y-2 bg-slate-100/95 px-4 py-2 backdrop-blur md:static md:mx-0 md:bg-transparent md:p-0 md:backdrop-blur-none">
        <div className="flex space-x-1.5 text-xs font-bold md:max-w-md">
          {[
            ['open', 'Open now'],
            ['closed', 'Closed'],
            ['all', 'All'],
          ].map(([k, label]) => (
            <button
              key={k}
              onClick={() => setStatus(k)}
              aria-pressed={status === k}
              className={`seg ${status === k ? 'border-nurse-800 bg-nurse-800 text-white' : 'border-slate-200 bg-white text-slate-600'}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {error && <ErrorBox message={error} onRetry={reload} />}
      <div className="grid gap-3 md:grid-cols-2 md:gap-4 lg:grid-cols-3">
        {!loading && data && items.length === 0 && (
          <Empty title="No job alerts here" text="New alerts will appear here and in your notifications." />
        )}
        {items.map((j) => (
          <JobCard key={j.id} job={j} />
        ))}
        {loading && page === 1 && <CardSkeleton count={3} className="h-36" />}
      </div>
      {loading && page > 1 && <Loader />}
      {hasMore && !loading && (
        <button onClick={() => setPage((p) => p + 1)} className="btn-light mx-auto flex w-full md:w-64">
          Load more
        </button>
      )}
    </div>
  );
}

export function JobDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { data, error, loading, reload } = useApi(`/jobs/${id}`);
  const [copied, setCopied] = useState(false);
  useTitle(data?.job?.title || 'Job');

  if (loading) return <Loader />;
  if (error)
    return (
      <div className="page-narrow">
        <ErrorBox message={error} onRetry={reload} />
        <Link to="/jobs" className="btn-light mt-3 w-full">
          All job alerts
        </Link>
      </div>
    );
  const j = data.job;

  const share = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) await navigator.share({ title: j.title, text: `${j.title} — ${j.organization}`, url });
      else {
        await navigator.clipboard.writeText(url);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }
    } catch {
      /* cancelled */
    }
  };

  const Row = ({ icon: I, label, value }) =>
    value ? (
      <div className="flex items-start gap-2.5 py-2">
        <I className="mt-0.5 h-4 w-4 shrink-0 text-nurse-600" />
        <div>
          <div className="text-[10px] font-bold uppercase tracking-wide text-slate-400">{label}</div>
          <div className="text-xs font-semibold text-slate-800">{value}</div>
        </div>
      </div>
    ) : null;

  return (
    <div className="page-narrow">
      <button
        onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/jobs'))}
        className="-ml-1 flex min-h-[36px] items-center gap-1 px-1 text-xs font-bold text-nurse-700"
      >
        <ArrowLeft className="h-4 w-4" /> Back
      </button>

      <div className={`rounded-3xl border bg-white p-4 shadow-sm ${j.isImportant ? 'border-amber-300' : 'border-slate-200'}`}>
        <DeadlineBadge lastDate={j.lastDate} />
        <h1 className="mt-2 text-base font-black leading-snug text-slate-900 md:text-xl">{j.title}</h1>
        <div className="text-sm font-semibold text-nurse-700">{j.organization}</div>
        {j.tags.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {j.tags.map((t, i) => (
              <span key={i} className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                {t}
              </span>
            ))}
          </div>
        )}

        <div className="mt-3 grid grid-cols-3 gap-2 text-center">
          {[
            ['Starts', j.startDate],
            ['Last date', j.lastDate],
            ['Exam date', j.examDate],
          ].map(([label, d]) => (
            <div
              key={label}
              className={`rounded-2xl border p-2 ${label === 'Last date' ? 'border-rose-200 bg-rose-50' : 'border-slate-200 bg-slate-50'}`}
            >
              <Calendar className={`mx-auto h-4 w-4 ${label === 'Last date' ? 'text-rose-500' : 'text-nurse-600'}`} />
              <div className="mt-1 text-[10px] font-bold uppercase text-slate-500">{label}</div>
              <div className="text-[11px] font-black text-slate-800">{d ? formatDate(d) : 'To be told'}</div>
            </div>
          ))}
        </div>

        <div className="mt-2 divide-y divide-slate-100">
          <Row icon={Users} label="Vacancies" value={j.vacancies} />
          <Row icon={MapPin} label="Location" value={j.location} />
          <Row icon={GraduationCap} label="Qualification" value={j.qualification} />
          <Row icon={Wallet} label="Salary / Pay level" value={j.salary} />
        </div>
      </div>

      {j.description && (
        <div className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm">
          <h3 className="mb-2 text-xs font-black uppercase tracking-wider text-slate-800">Details</h3>
          <p className="whitespace-pre-line text-xs leading-relaxed text-slate-700">{j.description}</p>
        </div>
      )}

      {j.links.length > 0 && (
        <div className="space-y-2 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm">
          <h3 className="text-xs font-black uppercase tracking-wider text-slate-800">Important links</h3>
          {j.links.map((l, i) => (
            <a
              key={i}
              href={l.url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-[44px] items-center justify-between rounded-xl border border-nurse-200 bg-nurse-50 px-3 py-2.5 text-xs font-bold text-nurse-800 hover:bg-nurse-100 md:text-sm"
            >
              {l.label}
              <ExternalLink className="h-4 w-4" />
            </a>
          ))}
        </div>
      )}

      <button onClick={share} className="btn-light w-full">
        <Share2 className="h-4 w-4" /> {copied ? 'Link copied' : 'Share this job'}
      </button>
      <p className="text-center text-[10px] text-slate-400">Always check the official notice before you apply.</p>
    </div>
  );
}
