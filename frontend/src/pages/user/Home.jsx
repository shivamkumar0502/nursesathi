import { Link, useNavigate } from 'react-router-dom';
import { Sparkles, Flame, ChevronRight, Briefcase } from 'lucide-react';
import { useSite } from '../../lib/site';
import { useAuth } from '../../lib/auth';
import { useApi, useTitle } from '../../lib/hooks';
import Icon, { COLORS } from '../../components/Icon';
import TestCard from '../../components/TestCard';
import JobCard from '../../components/JobCard';
import { ErrorBox, CardSkeleton } from '../../components/ui';

export default function Home() {
  const { site } = useSite();
  const { user } = useAuth();
  const navigate = useNavigate();
  const tests = useApi('/tests?featured=1');
  const jobs = useApi(site?.showJobsOnHome === false ? null : '/jobs?status=open&limit=3', [site?.showJobsOnHome]);
  const mine = useApi(user ? '/me/attempts?limit=1' : null, [user?.id]);
  const last = mine.data?.attempts?.[0];
  const s = site || {};
  useTitle('');

  return (
    <div className="page">
      {/* Hero + tiles: stacked on phones/portrait tablets, side by side on landscape tablets */}
      <div className="space-y-4 md:space-y-6 lg:grid lg:grid-cols-5 lg:gap-6 lg:space-y-0">
        {/* Brand hero card */}
        <section className="relative flex flex-col justify-center overflow-hidden rounded-3xl border border-nurse-700/60 bg-gradient-to-b from-nurse-900 via-nurse-800 to-nurse-900 p-5 text-center text-white shadow-xl md:p-8 lg:col-span-2">
          <div className="pointer-events-none absolute right-0 top-0 -mr-8 -mt-8 h-32 w-32 rounded-full bg-amber-400/10 blur-2xl" />
          <div className="pointer-events-none absolute bottom-0 left-0 -mb-8 -ml-8 h-32 w-32 rounded-full bg-nurse-500/20 blur-2xl" />

          <div className="relative mx-auto mb-3 h-24 w-24 md:h-28 md:w-28">
            <div className="flex h-full w-full items-center justify-center rounded-full border-2 border-amber-400 bg-white p-1 shadow-lg">
              <div className="relative flex h-full w-full flex-col items-center justify-center rounded-full border border-dashed border-nurse-600 bg-gradient-to-b from-sky-50 to-white p-1">
                <span className="text-3xl md:text-4xl">{s.heroEmoji}</span>
                <span className="mt-0.5 text-[7.5px] font-extrabold uppercase tracking-tighter text-nurse-800">{s.heroEmblemText}</span>
              </div>
            </div>
            <span className="absolute -left-2 top-1/2 -translate-y-1/2 text-xl font-black text-red-500">✚</span>
            <span className="absolute -right-2 top-1/2 -translate-y-1/2 text-xl font-black text-red-500">✚</span>
          </div>

          <div className="mb-2 inline-block rounded-xl border border-nurse-600/60 bg-nurse-950/90 px-4 py-1.5 shadow-inner md:px-8 md:py-2.5">
            <div className="text-[11px] font-extrabold uppercase tracking-widest text-nurse-200">{s.heroKicker}</div>
            <h2 className="text-xl font-black uppercase tracking-tight text-white md:text-3xl">
              {s.brandName} <span className="text-amber-400">{s.brandHighlight}</span>
            </h2>
            <div className="text-[11px] font-bold text-amber-300">{s.heroSubtitle}</div>
          </div>

          {s.heroRibbon && (
            <div className="mx-auto block w-fit rounded-full bg-amber-400 px-3 py-1 text-[10px] font-black uppercase tracking-wider text-nurse-950 shadow-sm">
              {s.heroRibbon}
            </div>
          )}
          <p className="mt-2 text-xs font-medium text-nurse-200 md:text-sm">{s.heroDescription}</p>
        </section>

        {/* Preparation module tiles */}
        <div className="lg:col-span-3 lg:flex lg:flex-col">
          <div className="mb-2.5 flex items-center justify-between px-1">
            <h3 className="section-title">
              <Sparkles className="h-4 w-4 text-nurse-600" />
              <span>{s.modulesTitle}</span>
            </h3>
            <span className="text-[11px] font-medium text-slate-500">{s.modulesBadge}</span>
          </div>
          <div className="grid grid-cols-3 gap-2.5 md:grid-cols-6 md:gap-3 lg:flex-1 lg:grid-cols-3">
            {(s.modules || []).map((m, i) => {
              const c = COLORS[m.color] || COLORS.blue;
              const external = /^https?:\/\//.test(m.link || '');
              const inner = (
                <>
                  <div className={`mb-2 flex h-12 w-12 items-center justify-center rounded-xl text-white shadow-md ${c.bg}`}>
                    <Icon name={m.icon} className="h-6 w-6" />
                  </div>
                  <span className="text-xs font-bold leading-tight text-slate-800">{m.label}</span>
                  <span className={`mt-0.5 text-[9px] font-semibold ${c.text}`}>{m.sub}</span>
                </>
              );
              const cls =
                'flex flex-col items-center rounded-2xl border border-slate-200/80 bg-white p-3 text-center shadow-sm transition-all hover:-translate-y-0.5 hover:border-nurse-300 hover:shadow-md active:scale-95 md:py-4 lg:justify-center';
              return external ? (
                <a key={i} href={m.link} target="_blank" rel="noreferrer" className={cls}>
                  {inner}
                </a>
              ) : (
                <Link key={i} to={m.link || '/'} className={cls}>
                  {inner}
                </Link>
              );
            })}
          </div>
        </div>
      </div>

      {/* Last attempt */}
      {last && (
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 p-4 text-white shadow-lg">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <span className="rounded-full bg-black/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider">Recent Attempt</span>
              <div className="mt-1 truncate text-sm font-black">{last.testTitle}</div>
              <p className="mt-0.5 text-xs font-medium text-emerald-100">
                Score: {last.score.toFixed(2)} / {last.total} | Accuracy: {last.accuracy}%
              </p>
            </div>
            <button
              onClick={() => navigate(`/results/${last.id}`)}
              className="flex shrink-0 items-center space-x-1 rounded-xl bg-white px-3 py-2 text-xs font-bold text-emerald-800 shadow transition-transform active:scale-95"
            >
              <span>Result</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Featured tests */}
      <div className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h3 className="section-title">
            <Flame className="h-4 w-4 text-red-500" />
            <span>{s.featuredTitle}</span>
          </h3>
          <Link to="/tests" className="text-xs font-bold text-nurse-600">
            View All ({tests.data?.tests?.length ?? 0})
          </Link>
        </div>
        {tests.error && <ErrorBox message={tests.error} onRetry={tests.reload} />}
        <div className="grid gap-3 md:grid-cols-2 md:gap-4 lg:grid-cols-3">
          {tests.loading && <CardSkeleton count={3} />}
          {tests.data?.tests?.map((t) => (
            <TestCard key={t.id} test={t} />
          ))}
        </div>
      </div>

      {/* Job alerts */}
      {s.showJobsOnHome !== false && jobs.data?.jobs?.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <h3 className="section-title">
              <Briefcase className="h-4 w-4 text-amber-500" />
              <span>{s.jobsTitle || 'Latest Job Alerts'}</span>
            </h3>
            <Link to="/jobs" className="text-xs font-bold text-nurse-600">
              View All
            </Link>
          </div>
          <div className="grid gap-3 md:grid-cols-2 md:gap-4 lg:grid-cols-3">
            {jobs.data.jobs.map((j) => (
              <JobCard key={j.id} job={j} />
            ))}
          </div>
        </div>
      )}

      {/* Motto */}
      {s.mottoText && (
        <div className="rounded-2xl border border-nurse-800 bg-nurse-900 p-3 text-center text-xs font-semibold text-white shadow md:p-4 md:text-sm">
          {s.mottoText}
          {s.mottoSub && <div className="mt-0.5 text-[10px] font-normal text-nurse-300 md:text-xs">{s.mottoSub}</div>}
        </div>
      )}
    </div>
  );
}
