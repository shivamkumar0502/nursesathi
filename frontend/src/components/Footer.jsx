import { Link } from 'react-router-dom';
import { ArrowUp, BookOpen, Briefcase, FileText, Heart, Trophy } from 'lucide-react';

const FOOTER_LINKS = [
  { to: '/', label: 'Home' },
  { to: '/about', label: 'About NurseSathi' },
  { to: '/tests', label: 'Mock Tests' },
  { to: '/classes', label: 'Video Classes' },
  { to: '/notes', label: 'Study Notes' },
  { to: '/ranks', label: 'Rank Hub' },
  { to: '/jobs', label: 'Nursing Jobs' },
];

export default function Footer() {
  const year = new Date().getFullYear();

  return (
    <footer className="mt-10 border-t border-slate-200 bg-white text-slate-600">
      <div className="shell grid gap-8 py-9 sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr] lg:gap-12 lg:py-12">
        <div className="max-w-md">
          <Link to="/" className="inline-flex items-center gap-3" aria-label="Nurse Sathi home">
            <img
              src="/nursesathi-logo.jpeg"
              alt="Nurse Sathi"
              className="h-12 w-12 rounded-full border border-amber-300 bg-white object-contain"
              loading="lazy"
            />
            <span className="text-lg font-black tracking-tight text-nurse-900">
              NURSE <span className="text-amber-500">SATHI</span>
            </span>
          </Link>
          <p className="mt-3 text-sm leading-6 text-slate-500">
            Your trusted platform for nursing officer exam preparation. Practice smarter with mock tests,
            previous-year questions, study notes and nursing job updates.
          </p>
          <div className="mt-4 flex flex-wrap gap-2 text-xs font-semibold">
            <span className="rounded-full bg-nurse-50 px-3 py-1.5 text-nurse-700">NORCET</span>
            <span className="rounded-full bg-nurse-50 px-3 py-1.5 text-nurse-700">AIIMS</span>
            <span className="rounded-full bg-nurse-50 px-3 py-1.5 text-nurse-700">ESIC</span>
            <span className="rounded-full bg-nurse-50 px-3 py-1.5 text-nurse-700">RRB</span>
          </div>
        </div>

        <div>
          <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-900">Explore</h2>
          <ul className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 text-sm sm:grid-cols-1">
            {FOOTER_LINKS.map((item) => (
              <li key={item.to}>
                <Link to={item.to} className="transition-colors hover:text-nurse-700">
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-900">Quick access</h2>
          <ul className="mt-4 space-y-3 text-sm">
            <li><Link to="/tests" className="inline-flex items-center gap-2 hover:text-nurse-700"><FileText className="h-4 w-4" /> Start practicing</Link></li>
            <li><Link to="/notes" className="inline-flex items-center gap-2 hover:text-nurse-700"><BookOpen className="h-4 w-4" /> Revision notes</Link></li>
            <li><Link to="/ranks" className="inline-flex items-center gap-2 hover:text-nurse-700"><Trophy className="h-4 w-4" /> Check your rank</Link></li>
            <li><Link to="/jobs" className="inline-flex items-center gap-2 hover:text-nurse-700"><Briefcase className="h-4 w-4" /> Latest job alerts</Link></li>
          </ul>
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="mt-5 inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-600 transition hover:border-nurse-300 hover:text-nurse-700"
          >
            Back to top <ArrowUp className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="border-t border-slate-100 bg-slate-50">
        <div className="shell flex flex-col gap-2 pb-[calc(5.5rem+env(safe-area-inset-bottom))] pt-4 text-center text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:text-left md:pb-4">
          <p>© {year} Nurse Sathi. All rights reserved.</p>
          <p className="inline-flex items-center justify-center gap-1">Made for nursing aspirants <Heart className="h-3 w-3 fill-rose-500 text-rose-500" /></p>
        </div>
      </div>
    </footer>
  );
}
