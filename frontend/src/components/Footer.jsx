import { Link } from 'react-router-dom';
import {
  ArrowUp,
  BookOpen,
  Briefcase,
  FileText,
  Heart,
  Mail,
  MessageCircle,
  Phone,
  Send,
  Trophy,
} from 'lucide-react';

const FOOTER_LINKS = [
  { to: '/', label: 'Home' },
  { to: '/tests', label: 'Mock Tests' },
  { to: '/classes', label: 'Video Classes' },
  { to: '/notes', label: 'Study Notes' },
  { to: '/ranks', label: 'Rank Hub' },
  { to: '/jobs', label: 'Nursing Jobs' },
];

const CONTACT_LINKS = [
  { label: 'Telegram Channel', detail: 'Follow exam updates', href: 'https://t.me/nurseSathi', icon: Send },
  { label: 'WhatsApp Channel', detail: 'Join our community', href: 'https://whatsapp.com/channel/0029VbE9QD8CxoAx3jq0I929', icon: MessageCircle },
  { label: 'Call us', detail: '+91 95289 34865', href: 'tel:+919528934865', icon: Phone },
  { label: 'Email us', detail: 'nursesathi98@gmail.com', href: 'mailto:nursesathi98@gmail.com', icon: Mail },
];

export default function Footer() {
  const year = new Date().getFullYear();

  return (
    <footer className="relative mt-14 overflow-hidden border-t border-nurse-800 bg-gradient-to-br from-nurse-950 via-nurse-900 to-slate-950 text-slate-200">
      <div className="pointer-events-none absolute -right-24 -top-28 h-80 w-80 rounded-full bg-amber-400/10 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-32 left-1/4 h-72 w-72 rounded-full bg-cyan-400/10 blur-3xl" />

      <div className="shell relative grid gap-10 py-12 sm:grid-cols-2 lg:grid-cols-[1.35fr_0.8fr_0.9fr_1.2fr] lg:gap-12 lg:py-16">
        <div className="max-w-sm">
          <Link to="/" className="inline-flex items-center gap-3" aria-label="Nurse Sathi home">
            <img
              src="/nursesathi-logo.jpeg"
              alt="Nurse Sathi"
              className="h-14 w-14 rounded-full border-2 border-amber-300 bg-white object-contain shadow-lg"
              loading="lazy"
            />
            <span className="text-xl font-black tracking-tight text-white">
              NURSE <span className="text-amber-400">SATHI</span>
            </span>
          </Link>
          <p className="mt-5 text-sm leading-7 text-slate-300">
            Your trusted companion for nursing officer exam preparation. Practice with focused mock tests,
            previous-year questions, revision notes and the latest nursing job updates.
          </p>
          <div className="mt-5 flex flex-wrap gap-2 text-xs font-bold">
            {['NORCET', 'AIIMS', 'ESIC', 'RRB'].map((tag) => (
              <span key={tag} className="rounded-full border border-white/10 bg-white/10 px-3 py-1.5 text-amber-200">{tag}</span>
            ))}
          </div>
        </div>

        <div>
          <h2 className="text-sm font-black uppercase tracking-[0.16em] text-white">Explore</h2>
          <ul className="mt-5 space-y-3.5 text-sm text-slate-300">
            {FOOTER_LINKS.map((item) => (
              <li key={item.to}>
                <Link to={item.to} className="transition-colors hover:text-amber-300">{item.label}</Link>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h2 className="text-sm font-black uppercase tracking-[0.16em] text-white">Quick access</h2>
          <ul className="mt-5 space-y-4 text-sm text-slate-300">
            <li><Link to="/tests" className="inline-flex items-center gap-2.5 transition-colors hover:text-amber-300"><FileText className="h-4 w-4 text-amber-300" /> Start practicing</Link></li>
            <li><Link to="/notes" className="inline-flex items-center gap-2.5 transition-colors hover:text-amber-300"><BookOpen className="h-4 w-4 text-amber-300" /> Revision notes</Link></li>
            <li><Link to="/ranks" className="inline-flex items-center gap-2.5 transition-colors hover:text-amber-300"><Trophy className="h-4 w-4 text-amber-300" /> Check your rank</Link></li>
            <li><Link to="/jobs" className="inline-flex items-center gap-2.5 transition-colors hover:text-amber-300"><Briefcase className="h-4 w-4 text-amber-300" /> Latest job alerts</Link></li>
          </ul>
        </div>

        <div>
          <h2 className="text-sm font-black uppercase tracking-[0.16em] text-white">Stay connected</h2>
          <p className="mt-3 text-sm leading-6 text-slate-400">Get updates and reach the NurseSathi team.</p>
          <ul className="mt-4 space-y-3">
            {CONTACT_LINKS.map((item) => {
              const Icon = item.icon;
              return (
                <li key={item.label}>
                  <a
                    href={item.href}
                    target={item.href.startsWith('http') ? '_blank' : undefined}
                    rel={item.href.startsWith('http') ? 'noopener noreferrer' : undefined}
                    className="group flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.04] p-3 transition hover:border-amber-300/40 hover:bg-white/[0.08]"
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/10 text-amber-300">
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-xs font-bold text-white">{item.label}</span>
                      <span className="mt-0.5 block break-all text-[11px] text-slate-400">{item.detail}</span>
                    </span>
                  </a>
                </li>
              );
            })}
          </ul>
        </div>
      </div>

      <div className="relative border-t border-white/10 bg-black/15">
        <div className="shell flex flex-col gap-3 py-5 pb-[calc(6rem+env(safe-area-inset-bottom))] text-center text-xs text-slate-400 sm:flex-row sm:items-center sm:justify-between sm:text-left md:pb-5">
          <p>© {year} Nurse Sathi. All rights reserved.</p>
          <p className="inline-flex items-center justify-center gap-1.5">Made for nursing aspirants <Heart className="h-3.5 w-3.5 fill-rose-500 text-rose-500" /></p>
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="mx-auto inline-flex min-h-10 items-center gap-2 rounded-xl border border-white/15 px-4 py-2 font-bold text-slate-200 transition hover:border-amber-300/50 hover:text-amber-300 sm:mx-0"
          >
            Back to top <ArrowUp className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </footer>
  );
}
