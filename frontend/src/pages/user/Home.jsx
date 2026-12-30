import { useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Sparkles, Flame, ChevronRight, Briefcase } from 'lucide-react';
import { useSite } from '../../lib/site';
import { useAuth } from '../../lib/auth';
import { useApi, useTitle } from '../../lib/hooks';
import Icon, { COLORS } from '../../components/Icon';
import TestCard from '../../components/TestCard';
import JobCard from '../../components/JobCard';
import InstallBanner from '../../components/InstallBanner';
import { ErrorBox, CardSkeleton } from '../../components/ui';
import { usePauseOffscreen, useTilt } from '../../lib/motion';

// Darker shade of each tile colour, used as the visible "side" of the 3D key.
const KEY_EDGE = {
  blue: '#1d4ed8', rose: '#be123c', emerald: '#047857', orange: '#c2410c', pink: '#be185d',
  sky: '#0369a1', violet: '#6d28d9', amber: '#b45309', teal: '#0f766e', slate: '#334155',
};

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
  const heroRef = useRef(null);
  useTilt(heroRef, { max: 7 });
  usePauseOffscreen(heroRef);

  return (
    <div className="page">
      {/* Hero + tiles: stacked on phones/portrait tablets, side by side on landscape tablets */}
      <div className="space-y-4 md:space-y-6 lg:grid lg:grid-cols-5 lg:gap-6 lg:space-y-0">
        {/* Brand hero: tilts in 3D on desktop, logo medal + ECG trace */}
        <div className="scene lg:col-span-2">
          <section
            ref={heroRef}
            className="tilt hero-3d relative flex h-full flex-col items-center justify-center overflow-hidden rounded-[28px] border border-nurse-700/60 px-5 pb-16 pt-8 text-center text-white shadow-[0_30px_60px_-30px_rgba(5,30,48,0.9)] md:px-8 md:pb-[4.5rem]"
          >
            <div className="hero-grid" />
            <div className="tilt-glare" />

            <div className="relative mb-5 h-36 w-36 sm:h-40 sm:w-40 md:h-44 md:w-44" style={{ transformStyle: 'preserve-3d' }}>
              <span className="orbit" aria-hidden="true" />
              <span className="orbit orbit-2" aria-hidden="true" />
              <div className="medal relative h-full w-full rounded-full bg-gradient-to-b from-amber-300 to-amber-600 p-[3px] shadow-[0_18px_30px_-10px_rgba(0,0,0,0.6)]">
                <div className="h-full w-full overflow-hidden rounded-full bg-white p-1">
                  <img
                    src="/nursesathi-logo-v2.webp"
                    alt="Nurse Sathi — Nursing Exam Coaching"
                    className="h-full w-full rounded-full object-contain"
                    fetchPriority="high"
                  />
                </div>
              </div>
            </div>

            <div className="z-lift-1 relative">
              {s.heroKicker && <p className="text-xs font-semibold text-nurse-200 md:text-sm">{s.heroKicker}</p>}
              <h2 className="mt-1 font-display text-3xl font-extrabold leading-none tracking-tight text-white [text-shadow:0_3px_0_#0a1a44,0_10px_24px_rgba(0,0,0,0.45)] md:text-5xl">
                {s.brandName} <span className="text-amber-400">{s.brandHighlight}</span>
              </h2>
              {s.heroSubtitle && <p className="mt-2 text-xs font-bold text-amber-300 md:text-sm">{s.heroSubtitle}</p>}
            </div>

            {s.heroRibbon && (
              <div className="z-lift-1 relative mt-3 rounded-md border-2 border-amber-400 bg-gradient-to-b from-red-500 to-red-700 px-4 py-1 text-xs font-extrabold italic text-white shadow-[0_4px_0_#7f1d1d]">
                {s.heroRibbon}
              </div>
            )}
            {s.heroDescription && <p className="relative mt-3 max-w-xs text-xs font-medium text-nurse-200 md:text-sm">{s.heroDescription}</p>}

            {/* Heartbeat trace */}
            <svg
              className="pointer-events-none absolute inset-x-0 bottom-2 h-10 w-full md:h-12"
              viewBox="0 0 400 60"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <path
                d="M0 34 H120 l8 -6 l8 6 H160 l6 10 l10 -40 l10 50 l8 -20 H250 l8 -8 l10 8 H400"
                fill="none"
                stroke="rgb(239 68 68 / 0.22)"
                strokeWidth="2"
              />
              <path
                className="ecg-path"
                pathLength="1"
                d="M0 34 H120 l8 -6 l8 6 H160 l6 10 l10 -40 l10 50 l8 -20 H250 l8 -8 l10 8 H400"
                fill="none"
                stroke="#ef4444"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </section>
        </div>

        {/* Preparation module tiles */}
        <div className="lg:col-span-3 lg:flex lg:flex-col">
          <div className="mb-2.5 flex items-center justify-between px-1">
            <h3 className="section-title">
              <Sparkles className="h-4 w-4 text-nurse-600" />
              <span>{s.modulesTitle}</span>
            </h3>
            <span className="text-[11px] font-medium text-slate-500">{s.modulesBadge}</span>
          </div>
          <div className="grid grid-cols-2 gap-x-3 gap-y-4 pb-1 sm:grid-cols-3 md:grid-cols-3 md:gap-4 lg:flex-1 lg:grid-cols-3">
            {(s.modules || []).map((m, i) => {
              const c = COLORS[m.color] || COLORS.blue;
              const external = /^https?:\/\//.test(m.link || '');
              const inner = (
                <>
                  <div className={`key-icon mb-2 flex h-12 w-12 items-center justify-center rounded-xl text-white ${c.bg}`}>
                    <Icon name={m.icon} className="h-6 w-6" />
                  </div>
                  <span className="text-xs font-bold leading-tight text-slate-800">{m.label}</span>
                  <span className={`mt-0.5 text-[9px] font-semibold ${c.text}`}>{m.sub}</span>
                </>
              );
              const cls =
                'key-3d flex flex-col items-center rounded-2xl border border-slate-200/80 bg-white p-3 text-center sm:p-4 lg:justify-center';
              const style = { '--key-edge': KEY_EDGE[m.color] || KEY_EDGE.blue };
              return external ? (
                <a key={i} href={m.link} target="_blank" rel="noreferrer" className={cls} style={style}>
                  {inner}
                </a>
              ) : (
                <Link key={i} to={m.link || '/'} className={cls} style={style}>
                  {inner}
                </Link>
              );
            })}
          </div>
        </div>
      </div>

      {/* Last attempt */}
      {last && (
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 p-4 text-white shadow-[0_5px_0_#0f766e,0_16px_24px_-14px_rgba(15,118,110,0.7)]">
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

      <InstallBanner />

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
        <div className="hero-3d rounded-2xl border border-nurse-800 p-4 text-center text-sm font-semibold text-white shadow-[0_5px_0_#0a1a44] md:p-5 md:text-base">
          {s.mottoText}
          {s.mottoSub && <div className="mt-0.5 text-[10px] font-normal text-nurse-300 md:text-xs">{s.mottoSub}</div>}
        </div>
      )}
    </div>
  );
}
