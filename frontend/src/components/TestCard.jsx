import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Play, AlertCircle, Crown } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { PremiumBadge, PremiumModal } from './Premium';

export default function TestCard({ test, rounded = 'rounded-2xl', extraAction }) {
  const { user } = useAuth();
  const [showPremium, setShowPremium] = useState(false);
  // Logged-out students go to login from the test page as before; only signed-in free students see the lock.
  const locked = test.isFree === false && user && !user.isPremium && user.role !== 'admin';
  return (
    <article
      className={`relative flex h-full flex-col overflow-hidden card-3d border border-slate-200 bg-white p-4 transition-transform duration-200 [@media(hover:hover)]:hover:-translate-y-1 ${rounded}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="mb-1 flex flex-wrap gap-1">
            <span className="inline-block rounded-full bg-nurse-100 px-2 py-0.5 text-[10px] font-black uppercase text-nurse-800">
              {test.examType}
            </span>
            {test.isFree === false && <PremiumBadge />}
            {test.kind === 'pyq' && (
              <span className="inline-block rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-black uppercase text-rose-700">PYQ</span>
            )}
          </div>
          <h4 className="text-sm font-bold leading-snug text-slate-900">{test.title}</h4>
        </div>
      </div>

      {test.tags?.length > 0 && (
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {test.tags.map((tag, i) => (
            <span key={i} className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">
              {tag}
            </span>
          ))}
        </div>
      )}

      <div className="flex-1" />
      <div className="mt-2 grid grid-cols-3 gap-2 border-b border-t border-slate-100 py-3 text-center">
        <div>
          <span className="block text-[10px] font-medium text-slate-400">Questions</span>
          <span className="text-xs font-bold text-slate-800">{test.totalQuestions} Qs</span>
        </div>
        <div>
          <span className="block text-[10px] font-medium text-slate-400">Duration</span>
          <span className="text-xs font-bold text-slate-800">{test.durationMinutes} Mins</span>
        </div>
        <div>
          <span className="block text-[10px] font-medium text-slate-400">Attempts</span>
          <span className="text-xs font-bold text-emerald-600">{test.attemptsCount.toLocaleString('en-IN')}</span>
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between pt-1">
        <div className="flex items-center space-x-1 text-[10px] text-slate-500">
          <AlertCircle className="h-3.5 w-3.5 text-amber-500" />
          <span>Negative Marking: -{test.negativeMarking}</span>
        </div>
        <div className="flex gap-2">
          {extraAction}
          {test.totalQuestions > 0 && locked ? (
            <button
              onClick={() => setShowPremium(true)}
              className="flex min-h-[40px] items-center space-x-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-amber-950 shadow-md shadow-amber-500/30 transition-all hover:bg-amber-400 active:scale-95"
            >
              <Crown className="h-3.5 w-3.5" />
              <span>Unlock</span>
            </button>
          ) : test.totalQuestions > 0 ? (
            <Link
              to={`/tests/${test.id}/start`}
              className="flex min-h-[40px] items-center space-x-1.5 rounded-xl bg-nurse-600 px-4 py-2 text-xs font-bold text-white shadow-md shadow-nurse-600/30 transition-all hover:bg-nurse-700 active:scale-95"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              <span>Start Test</span>
            </Link>
          ) : (
            <span className="rounded-xl bg-slate-100 px-3 py-2 text-xs font-bold text-slate-400">Coming soon</span>
          )}
        </div>
      </div>
      {showPremium && <PremiumModal itemTitle={test.title} onClose={() => setShowPremium(false)} />}
    </article>
  );
}
