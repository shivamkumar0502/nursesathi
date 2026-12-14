import { useEffect } from 'react';
import confetti from 'canvas-confetti';
import { Trophy, CheckCircle2, XCircle, MinusCircle, ArrowRight, RotateCcw, Sparkles, Award, Zap } from 'lucide-react';

export default function TestResultView({
  result,
  cutoffLabel = 'Expected Cut-Off Benchmark',
  cutoffPercent = 50,
  onViewSolutions,
  onViewLeaderboard,
  onReattempt,
  onGoHome,
}) {
  const { score, totalMarks, correctCount, incorrectCount, unattemptedCount, accuracy, rankStats, timeSpentSeconds, test } = result;

  useEffect(() => {
    // Fire festive celebratory confetti on result screen
    try {
      if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
      confetti({
        particleCount: 80,
        spread: 60,
        origin: { y: 0.6 },
      });
    } catch {
      // safe fallback
    }
  }, []);

  const formatMinutes = (secs) => {
    const mins = Math.floor(secs / 60);
    const rem = secs % 60;
    return `${mins}m ${rem}s`;
  };

  return (
    <div className="page-narrow">
      {/* Test Title header */}
      <div className="pt-2 text-center">
        <span className="rounded-full bg-nurse-100 px-3 py-1 text-[10px] font-black uppercase tracking-wider text-nurse-800">
          {test.examType} • Test Completed
        </span>
        <h1 className="mt-1 text-base font-black text-slate-900 md:text-xl">{test.title}</h1>
      </div>

      {/* 🏆 BIG RANK & PERCENTILE HERO CARD */}
      <div className="relative overflow-hidden rounded-3xl border border-amber-400/30 bg-gradient-to-br from-nurse-900 via-nurse-800 to-nurse-950 p-5 text-center text-white shadow-xl">
        {/* Glow effect */}
        <div className="pointer-events-none absolute right-0 top-0 h-36 w-36 rounded-full bg-amber-400/10 blur-2xl"></div>

        <div className="mb-3 inline-flex items-center space-x-1.5 rounded-full bg-amber-400 px-3 py-0.5 text-[11px] font-black uppercase text-nurse-950 shadow">
          <Trophy className="h-3.5 w-3.5 fill-current" />
          <span>All India Standing</span>
        </div>

        {/* User Rank Display */}
        <div className="space-y-1">
          <div className="text-xs font-semibold tracking-wide text-nurse-200">Your All-India Rank</div>
          <div className="flex items-center justify-center space-x-2 text-4xl font-black text-white">
            <span className="text-amber-400">#{rankStats.rank}</span>
            <span className="text-sm font-normal text-nurse-300">/ {rankStats.totalParticipants.toLocaleString()} Students</span>
          </div>
          <p className="text-[11px] font-medium text-nurse-200">
            <span className="font-bold text-amber-300">{rankStats.totalParticipants.toLocaleString('en-IN')}</span>{' '}
            {rankStats.totalParticipants === 1 ? 'student has' : 'students have'} taken this test
          </p>
        </div>

        {/* 3 Pillars in Hero: Percentile, Score, Accuracy */}
        <div className="mt-4 grid grid-cols-3 gap-2 border-t border-nurse-700/60 pt-3">
          <div className="backdrop-blur-xs rounded-2xl bg-white/10 p-2.5">
            <span className="block text-[10px] font-medium text-nurse-200">Percentile</span>
            <span className="text-sm font-black text-amber-300">{rankStats.percentile}%</span>
          </div>

          <div className="backdrop-blur-xs rounded-2xl bg-white/10 p-2.5">
            <span className="block text-[10px] font-medium text-nurse-200">Total Marks</span>
            <span className="text-sm font-black text-white">
              {Number(score).toFixed(2)} <span className="text-[10px] font-normal text-nurse-300">/{totalMarks}</span>
            </span>
          </div>

          <div className="backdrop-blur-xs rounded-2xl bg-white/10 p-2.5">
            <span className="block text-[10px] font-medium text-nurse-200">Accuracy</span>
            <span className="text-sm font-black text-emerald-400">{accuracy}%</span>
          </div>
        </div>
      </div>

      {/* PRIMARY CTA: Check Detailed Solution & Explanation */}
      <div className="space-y-3 rounded-3xl border-2 border-nurse-600 bg-white p-4 shadow-md">
        <div className="flex items-center space-x-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-nurse-100 text-nurse-800">
            <Sparkles className="h-6 w-6 text-nurse-600" />
          </div>
          <div>
            <h3 className="text-sm font-black leading-tight text-slate-900">View Detailed Solutions & Notes</h3>
            <p className="mt-0.5 text-xs text-slate-500">
              See a clear explanation for every question, why the other options are wrong, and nursing and exam tips.
            </p>
          </div>
        </div>

        <button
          onClick={onViewSolutions}
          className="flex w-full items-center justify-center space-x-2 rounded-2xl bg-nurse-600 py-3.5 text-xs font-bold text-white shadow-lg shadow-nurse-600/30 transition-transform hover:bg-nurse-700 active:scale-95 sm:text-sm"
        >
          <span>Open Detailed Explanations</span>
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>

      {/* Answer Performance Matrix */}
      <div className="space-y-3 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm">
        <h4 className="flex items-center justify-between text-xs font-black uppercase tracking-wider text-slate-800">
          <span>Question Response Breakdown</span>
          <span className="text-[10px] font-normal text-slate-500">Time: {formatMinutes(timeSpentSeconds)}</span>
        </h4>

        <div className="grid grid-cols-3 gap-2.5 text-center">
          {/* Correct */}
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3">
            <div className="mx-auto mb-1 flex h-6 w-6 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
              <CheckCircle2 className="h-4 w-4" />
            </div>
            <span className="block text-lg font-black text-emerald-700">{correctCount}</span>
            <span className="text-[10px] font-bold uppercase text-emerald-800">Correct (+{correctCount})</span>
          </div>

          {/* Incorrect */}
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-3">
            <div className="mx-auto mb-1 flex h-6 w-6 items-center justify-center rounded-full bg-rose-100 text-rose-700">
              <XCircle className="h-4 w-4" />
            </div>
            <span className="block text-lg font-black text-rose-700">{incorrectCount}</span>
            <span className="text-[10px] font-bold uppercase text-rose-800">
              Wrong (-{(incorrectCount * test.negativeMarking).toFixed(2)})
            </span>
          </div>

          {/* Unattempted */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
            <div className="mx-auto mb-1 flex h-6 w-6 items-center justify-center rounded-full bg-slate-100 text-slate-600">
              <MinusCircle className="h-4 w-4" />
            </div>
            <span className="block text-lg font-black text-slate-700">{unattemptedCount}</span>
            <span className="text-[10px] font-bold uppercase text-slate-600">Skipped (0)</span>
          </div>
        </div>
      </div>

      {/* AIIMS NORCET Expected Cutoff Meter */}
      <div className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm">
        <h4 className="mb-2 flex items-center space-x-1.5 text-xs font-black uppercase tracking-wider text-slate-800">
          <Zap className="h-4 w-4 text-amber-500" />
          <span>{cutoffLabel}</span>
        </h4>
        <div className="space-y-2 text-xs">
          <div>
            <div className="mb-1 flex justify-between text-[11px] text-slate-600">
              <span>UR / EWS Cut-off: ~{cutoffPercent}%</span>
              <span className={score >= totalMarks * (cutoffPercent / 100) ? 'font-bold text-emerald-600' : 'font-bold text-rose-600'}>
                {score >= totalMarks * (cutoffPercent / 100) ? 'Cleared ✅' : 'Below Target'}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
              <div className="h-full rounded-full bg-nurse-600" style={{ width: `${Math.min(100, (score / totalMarks) * 100)}%` }}></div>
            </div>
          </div>
        </div>
      </div>

      {/* Secondary Actions */}
      <div className="grid grid-cols-2 gap-2.5">
        <button
          onClick={onViewLeaderboard}
          className="flex items-center justify-center space-x-1.5 rounded-2xl border border-slate-300 bg-white py-3 text-xs font-bold text-slate-800 shadow-sm hover:bg-slate-50 active:scale-95"
        >
          <Award className="h-4 w-4 text-amber-500" />
          <span>Leaderboard</span>
        </button>

        <button
          onClick={onReattempt}
          className="flex items-center justify-center space-x-1.5 rounded-2xl border border-slate-300 bg-white py-3 text-xs font-bold text-slate-800 shadow-sm hover:bg-slate-50 active:scale-95"
        >
          <RotateCcw className="h-4 w-4 text-nurse-600" />
          <span>Re-attempt</span>
        </button>
      </div>

      <button onClick={onGoHome} className="w-full py-2 text-center text-xs font-bold text-nurse-700 hover:underline">
        ← Back to Home Dashboard
      </button>
    </div>
  );
}
