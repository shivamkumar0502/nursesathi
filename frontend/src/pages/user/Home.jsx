import { Link, useNavigate } from 'react-router-dom';
import {
  Sparkles, Flame, ChevronRight, Briefcase, ArrowUpRight, BookOpen,
  GraduationCap, Users, Send, MessageCircle, Phone, Award,
} from 'lucide-react';
import { useSite } from '../../lib/site';
import { useAuth } from '../../lib/auth';
import { useApi, useTitle } from '../../lib/hooks';
import Icon, { COLORS } from '../../components/Icon';
import TestCard from '../../components/TestCard';
import JobCard from '../../components/JobCard';
import { ErrorBox, CardSkeleton } from '../../components/ui';

const FACULTY = [
  {
    name: 'Ram Sir',
    role: 'Nursing Officer',
    institution: 'AIIMS New Delhi',
    subjects: ['Community Health Nursing (CHN)', 'Medical-Surgical Nursing (MSN)'],
    image: '/images/ram-sir.webp',
    imageAlt: 'Ram Sir, NurseSathi faculty',
    initials: 'RS',
  },
  {
    name: 'Ratan Sir',
    role: 'Nursing Officer',
    institution: 'ESIC Bhopal',
    subjects: ['Medical-Surgical Nursing (MSN)', 'Fundamentals of Nursing (FON)'],
    image: '/images/ratan-sir.webp',
    imageAlt: 'Ratan Sir, NurseSathi faculty',
    initials: 'RT',
  },
];

const CONTACTS = [
  {
    label: 'Telegram Channel',
    detail: 'Join for updates and announcements',
    href: 'https://t.me/nurseSathi',
    icon: Send,
    tone: 'bg-sky-50 text-sky-700 ring-sky-100',
    action: 'Join Telegram',
  },
  {
    label: 'WhatsApp Channel',
    detail: 'Follow NurseSathi updates',
    href: 'https://whatsapp.com/channel/0029VbE9QD8CxoAx3jq0I929',
    icon: MessageCircle,
    tone: 'bg-emerald-50 text-emerald-700 ring-emerald-100',
    action: 'Follow Channel',
  },
  {
    label: 'Call / WhatsApp',
    detail: '9528934865',
    href: 'https://wa.me/919528934865',
    icon: Phone,
    tone: 'bg-amber-50 text-amber-700 ring-amber-100',
    action: 'Contact Us',
  },
];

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

          <div className="relative mx-auto mb-3 flex h-28 w-28 items-center justify-center overflow-hidden rounded-full border-2 border-amber-400 bg-white p-1 shadow-lg sm:h-32 sm:w-32 md:h-36 md:w-36">
            <img
              src="/nursesathi-logo.jpeg"
              alt="Nurse Sathi — Together for a Better Future"
              className="h-full w-full rounded-full object-contain"
              fetchPriority="high"
            />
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
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-3 md:gap-4 lg:flex-1 lg:grid-cols-3">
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
                'flex flex-col items-center rounded-2xl border border-slate-200/80 bg-white p-3 text-center shadow-sm transition-all hover:-translate-y-0.5 hover:border-nurse-300 hover:shadow-md active:scale-95 sm:p-4 lg:justify-center';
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

      {/* About NurseSathi and faculty */}
      <section id="about" className="scroll-mt-24 space-y-5">
        <div className="mx-auto max-w-3xl text-center">
          <span className="inline-flex items-center gap-2 rounded-full bg-amber-50 px-3 py-1 text-[10px] font-extrabold uppercase tracking-[0.18em] text-amber-700 ring-1 ring-amber-200">
            <Award className="h-3.5 w-3.5" /> Our mission
          </span>
          <h2 className="mt-3 text-2xl font-black tracking-tight text-nurse-950 sm:text-3xl">
            Together for a <span className="text-amber-500">Better Future</span>
          </h2>
          <p className="mx-auto mt-3 max-w-2xl text-sm leading-6 text-slate-600 sm:text-base">
            NurseSathi is a focused learning platform for nursing aspirants preparing for NORCET,
            AIIMS, ESIC, RRB and other nursing officer examinations. Learn, practise and track your
            progress with mock tests, previous-year questions, study notes and performance insights.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          {[
            { icon: BookOpen, title: 'Focused Preparation', text: 'Exam-oriented mock tests, PYQs and revision resources.' },
            { icon: GraduationCap, title: 'Expert Guidance', text: 'Learn core nursing subjects with experienced faculty.' },
            { icon: Users, title: 'Aspirant Community', text: 'Stay connected with updates and a shared learning journey.' },
          ].map(({ icon: FeatureIcon, title, text }) => (
            <div key={title} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
              <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-nurse-50 text-nurse-700">
                <FeatureIcon className="h-5 w-5" />
              </div>
              <h3 className="text-sm font-extrabold text-slate-900">{title}</h3>
              <p className="mt-1.5 text-xs leading-5 text-slate-500">{text}</p>
            </div>
          ))}
        </div>

        <div className="space-y-3">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-nurse-600">Meet the mentors</p>
              <h3 className="mt-1 text-xl font-black text-slate-900 sm:text-2xl">Our Expert Faculty</h3>
            </div>
            <p className="text-xs text-slate-500">Guidance for NORCET & nursing examinations</p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {FACULTY.map((faculty, index) => (
              <article key={faculty.name} className="group overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition-all hover:-translate-y-1 hover:shadow-lg">
                <div className="relative h-64 overflow-hidden bg-gradient-to-br from-nurse-100 via-slate-100 to-amber-50 sm:h-72">
                  <img
                    src={faculty.image}
                    alt={faculty.imageAlt}
                    className="h-full w-full object-cover object-center transition-transform duration-500 group-hover:scale-[1.03]"
                    loading="lazy"
                    decoding="async"
                  />
                  <span className="absolute left-3 top-3 rounded-full border border-white/70 bg-white/90 px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider text-nurse-800 shadow-sm">
                    {index === 0 ? 'Faculty 01' : 'Faculty 02'}
                  </span>
                </div>
                <div className="p-4 sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h4 className="text-lg font-black text-slate-900">{faculty.name}</h4>
                      <p className="mt-0.5 text-xs font-semibold text-nurse-700">{faculty.role}</p>
                      <p className="text-xs text-slate-500">{faculty.institution}</p>
                    </div>
                    <span className="rounded-xl bg-amber-50 px-2.5 py-1.5 text-[10px] font-bold text-amber-800 ring-1 ring-amber-100">
                      NurseSathi Faculty
                    </span>
                  </div>
                  <div className="mt-4 flex flex-wrap gap-2">
                    {faculty.subjects.map((subject) => (
                      <span key={subject} className="rounded-lg bg-slate-100 px-2.5 py-1.5 text-[10px] font-semibold leading-4 text-slate-600">
                        {subject}
                      </span>
                    ))}
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Contact NurseSathi */}
      <section id="contact" className="scroll-mt-24 overflow-hidden rounded-3xl bg-gradient-to-br from-nurse-950 via-nurse-900 to-[#0b4965] p-5 text-white shadow-xl sm:p-7 md:p-8">
        <div className="grid gap-6 md:grid-cols-[1fr_1.2fr] md:items-center">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[10px] font-extrabold uppercase tracking-[0.18em] text-amber-300">
              <MessageCircle className="h-3.5 w-3.5" /> Get in touch
            </span>
            <h2 className="mt-3 text-2xl font-black tracking-tight sm:text-3xl">We’re here to help.</h2>
            <p className="mt-2 max-w-md text-sm leading-6 text-nurse-100/80">
              Have a question about preparation, classes or the platform? Connect with the NurseSathi team.
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            {CONTACTS.map(({ label, detail, href, icon: ContactIcon, tone, action }) => (
              <a
                key={label}
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="group rounded-2xl border border-white/10 bg-white/[0.07] p-4 transition hover:border-amber-300/50 hover:bg-white/[0.12] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
              >
                <span className={`flex h-10 w-10 items-center justify-center rounded-xl ring-1 ${tone}`}>
                  <ContactIcon className="h-5 w-5" />
                </span>
                <span className="mt-3 block text-sm font-extrabold text-white">{label}</span>
                <span className="mt-1 block min-h-8 text-[11px] leading-4 text-nurse-100/70">{detail}</span>
                <span className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-amber-300">
                  {action} <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                </span>
              </a>
            ))}
          </div>
        </div>
      </section>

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
