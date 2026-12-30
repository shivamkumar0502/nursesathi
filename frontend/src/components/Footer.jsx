import { useRef } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUp, Heart, Mail, MessageCircle, Phone } from 'lucide-react';
import { useSite } from '../lib/site';
import { usePauseOffscreen } from '../lib/motion';

const PREPARE = [
  { to: '/tests', label: 'Mock tests' },
  { to: '/tests?kind=pyq', label: 'Previous year papers' },
  { to: '/classes', label: 'Video classes' },
  { to: '/notes', label: 'Study notes' },
];
const TRACK = [
  { to: '/ranks', label: 'All-India rank' },
  { to: '/profile', label: 'My test history' },
  { to: '/jobs', label: 'Nursing job alerts' },
  { to: '/about', label: 'About Nurse Sathi' },
  { to: '/app', label: 'Install the app' },
];

const digits = (v) => String(v || '').replace(/\D/g, '');
const withCountry = (v) => (digits(v).length === 10 ? `91${digits(v)}` : digits(v));

function LinkGroup({ title, links }) {
  return (
    <nav aria-label={title}>
      <h2 className="font-display text-base font-extrabold text-white">{title}</h2>
      <ul className="mt-3 space-y-2.5 text-sm">
        {links.map((l) => (
          <li key={l.to}>
            <Link to={l.to} className="inline-block py-0.5 text-nurse-200 transition-colors hover:text-amber-300">
              {l.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export default function Footer() {
  const { site } = useSite();
  const s = site || {};
  const ref = useRef(null);
  usePauseOffscreen(ref);
  const year = new Date().getFullYear();
  const exams = (s.examCategories || []).filter((e) => e && e !== 'Other Nursing');
  const helpline = digits(s.helpline);
  const whatsapp = withCountry(s.premiumWhatsapp || s.helpline);

  return (
    <footer ref={ref} className="hero-3d relative mt-4 text-nurse-100 md:mt-2">
      {/* Heartbeat divider */}
      <svg className="pointer-events-none absolute left-0 top-2 h-10 w-full" viewBox="0 0 400 40" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 24 H170 l6 -8 l6 8 H200 l5 8 l8 -30 l8 36 l6 -14 H400" fill="none" stroke="rgb(239 68 68 / 0.25)" strokeWidth="2" />
        <path
          className="ecg-path"
          pathLength="1"
          d="M0 24 H170 l6 -8 l6 8 H200 l5 8 l8 -30 l8 36 l6 -14 H400"
          fill="none"
          stroke="#ef4444"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <div className="hero-grid opacity-60" />

      <div className="shell relative grid grid-cols-2 gap-x-6 gap-y-9 pb-8 pt-12 lg:grid-cols-[1.4fr_1fr_1fr_1.2fr] lg:gap-10 lg:pt-14">
        <div className="col-span-2 max-w-sm lg:col-span-1">
          <Link to="/" className="inline-flex items-center gap-3" aria-label={`${s.brandName || ''} ${s.brandHighlight || ''} home`}>
            <span className="rounded-full bg-gradient-to-b from-amber-300 to-amber-600 p-[2px] shadow-[0_6px_14px_-4px_rgba(0,0,0,0.6)]">
              <img
                src="/nursesathi-logo-v2.webp"
                alt=""
                className="h-12 w-12 rounded-full bg-white object-contain"
                loading="lazy"
              />
            </span>
            <span className="font-display text-2xl font-extrabold leading-none tracking-tight text-white">
              {s.brandName} <span className="text-amber-400">{s.brandHighlight}</span>
            </span>
          </Link>
          <p className="mt-4 text-sm leading-6 text-nurse-200">
            Mock tests, previous year papers, notes and job alerts for nursing officer exams — with an all-India rank
            after every test.
          </p>
          {exams.length > 0 && (
            <ul className="mt-4 flex flex-wrap gap-2 text-xs font-bold" aria-label="Exams covered">
              {exams.map((e) => (
                <li key={e} className="rounded-lg border border-nurse-600/70 bg-nurse-950/50 px-2.5 py-1 text-nurse-100 shadow-[0_2px_0_#0a1a44]">
                  {e}
                </li>
              ))}
            </ul>
          )}
        </div>

        <LinkGroup title="Prepare" links={PREPARE} />
        <LinkGroup title="Track" links={TRACK} />

        <div className="col-span-2 sm:max-w-sm lg:col-span-1">
          <h2 className="font-display text-base font-extrabold text-white">Need help?</h2>
          <p className="mt-3 text-sm text-nurse-200">Questions about tests or Premium? Talk to the team.</p>
          <div className="mt-4 flex flex-col gap-2.5">
            {whatsapp && (
              <a
                href={`https://wa.me/${whatsapp}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-emerald-500 px-4 text-sm font-bold text-white shadow-[0_4px_0_#047857] transition-transform active:translate-y-1 active:shadow-none"
              >
                <MessageCircle className="h-4 w-4" /> Chat on WhatsApp
              </a>
            )}
            {helpline && (
              <a
                href={`tel:${helpline}`}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-nurse-600 bg-nurse-950/40 px-4 text-sm font-bold text-white shadow-[0_4px_0_#0a1a44] transition-transform active:translate-y-1 active:shadow-none"
              >
                <Phone className="h-4 w-4" /> Call {s.helpline}
              </a>
            )}
            {s.contactEmail && (
              <a href={`mailto:${s.contactEmail}`} className="inline-flex items-center gap-2 py-1 text-sm text-nurse-200 hover:text-amber-300">
                <Mail className="h-4 w-4" /> {s.contactEmail}
              </a>
            )}
          </div>
        </div>
      </div>

      <div className="relative border-t border-white/10">
        <div className="shell flex flex-col items-center gap-3 pb-[calc(5.5rem+env(safe-area-inset-bottom))] pt-4 text-xs text-nurse-300 sm:flex-row sm:justify-between md:pb-5">
          <p>
            © {year} {s.brandName} {s.brandHighlight}
            <span className="mx-2 text-nurse-600">|</span>
            <span className="inline-flex items-center gap-1">
              Made for nursing aspirants <Heart className="h-3 w-3 fill-rose-500 text-rose-500" />
            </span>
          </p>
          <nav aria-label="Legal" className="flex items-center gap-4 font-semibold">
            <Link to="/privacy" className="py-2 text-nurse-100 underline-offset-4 hover:text-amber-300 hover:underline">
              Privacy policy
            </Link>
            <Link to="/delete-account" className="py-2 text-nurse-100 underline-offset-4 hover:text-amber-300 hover:underline">
              Delete account
            </Link>
          </nav>
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/15 px-3 font-bold text-nurse-100 transition hover:border-amber-400 hover:text-amber-300"
          >
            Back to top <ArrowUp className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </footer>
  );
}
