import { useState, useEffect, useRef } from 'react';
import { useSwipe, useKeys } from '../../lib/gestures';
import { fileUrl } from '../../lib/api';
import QuestionImage from '../../components/QuestionImage';
import ExamGuard, { useExamGuard } from '../../components/ExamGuard';
import { Clock, Bookmark, ChevronLeft, ChevronRight, Grid, CheckCircle2, X, Loader2 } from 'lucide-react';

export default function TestTakingView({
  test,
  questions,
  endsAt,
  watermark = '',
  initialAnswers = {},
  initialMarked = [],
  onProgress,
  submitting = false,
  onSubmitTest,
  onExitTest,
}) {
  const totalSeconds = (test?.durationMinutes || 15) * 60;
  const secondsLeftNow = () => Math.max(0, Math.round((endsAt - Date.now()) / 1000));
  const [currentIdx, setCurrentIdx] = useState(0);
  const [userAnswers, setUserAnswers] = useState(initialAnswers); // { [qId]: optionId }
  const [markedForReview, setMarkedForReview] = useState(() => new Set(initialMarked));
  const [timeLeftSeconds, setTimeLeftSeconds] = useState(secondsLeftNow);
  const [showPalette, setShowPalette] = useState(false);
  const [showSubmitConfirm, setShowSubmitConfirm] = useState(false);
  const [showExitConfirm, setShowExitConfirm] = useState(false);

  const guard = useExamGuard();

  // Refs keep the latest answers so the auto-submit at time-up sends them all.
  const answersRef = useRef(userAnswers);
  const markedRef = useRef(markedForReview);
  const submittedRef = useRef(false);
  answersRef.current = userAnswers;
  markedRef.current = markedForReview;

  // Latest callbacks kept in refs so the effects below run only when they should.
  const onProgressRef = useRef(onProgress);
  onProgressRef.current = onProgress;
  const submitRef = useRef(null);

  useEffect(() => {
    onProgressRef.current?.(userAnswers, Array.from(markedForReview));
  }, [userAnswers, markedForReview]);

  // Timer: based on the end time, so it stays correct after a page reload.
  useEffect(() => {
    const tick = () => {
      const left = Math.max(0, Math.round((endsAt - Date.now()) / 1000));
      setTimeLeftSeconds(left);
      if (left <= 0) {
        clearInterval(timer);
        submitRef.current?.();
      }
    };
    const timer = setInterval(tick, 1000);
    tick();
    return () => clearInterval(timer);
  }, [endsAt]);

  const formatTime = (secs) => {
    const mins = Math.floor(secs / 60);
    const remSecs = secs % 60;
    return `${mins.toString().padStart(2, '0')}:${remSecs.toString().padStart(2, '0')}`;
  };

  const currentQ = questions[currentIdx];

  const handleSelectOption = (optionId) => {
    setUserAnswers((prev) => ({
      ...prev,
      [currentQ.id]: optionId,
    }));
  };

  const handleClearResponse = () => {
    setUserAnswers((prev) => {
      const copy = { ...prev };
      delete copy[currentQ.id];
      return copy;
    });
  };

  const toggleMarkForReview = () => {
    setMarkedForReview((prev) => {
      const copy = new Set(prev);
      if (copy.has(currentQ.id)) {
        copy.delete(currentQ.id);
      } else {
        copy.add(currentQ.id);
      }
      return copy;
    });
  };

  const answeredCount = Object.keys(userAnswers).length;
  const markedCount = markedForReview.size;
  const unattemptedCount = questions.length - answeredCount;

  submitRef.current = handleFinalSubmit;
  function handleFinalSubmit() {
    if (submittedRef.current) return;
    submittedRef.current = true;
    setShowSubmitConfirm(false);
    onSubmitTest({
      answers: answersRef.current,
      marked: Array.from(markedRef.current),
      timeSpentSeconds: Math.min(totalSeconds, totalSeconds - secondsLeftNow()),
    }).catch?.(() => {
      submittedRef.current = false;
    });
  }

  const goPrev = () => setCurrentIdx((p) => Math.max(0, p - 1));
  const goNext = () => setCurrentIdx((p) => Math.min(questions.length - 1, p + 1));
  const swipe = useSwipe({ onLeft: goNext, onRight: goPrev });
  const anyDialog = showPalette || showSubmitConfirm || showExitConfirm || submitting || !!guard.reason;
  // Keyboard: A–F or 1–6 pick an option, ← → move, M marks for review
  const pick = (i) => () => currentQ.options[i] && handleSelectOption(currentQ.options[i].id);
  useKeys(
    {
      ArrowLeft: goPrev,
      ArrowRight: goNext,
      m: toggleMarkForReview,
      a: pick(0),
      b: pick(1),
      c: pick(2),
      d: pick(3),
      e: pick(4),
      f: pick(5),
      1: pick(0),
      2: pick(1),
      3: pick(2),
      4: pick(3),
      5: pick(4),
      6: pick(5),
    },
    !anyDialog
  );

  // Start each question at the top on phones
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [currentIdx]);

  // Fetch the next question's image early so it is ready on slow internet
  const nextImage = questions[currentIdx + 1]?.imageUrl;
  useEffect(() => {
    if (nextImage) new Image().src = fileUrl(nextImage);
  }, [nextImage]);

  // Palette (number grid) — shown in a bottom sheet on phones, beside the question on tablets
  const paletteBody = (inSheet) => (
    <>
      {/* Status Legend */}
      <div className="my-3 grid grid-cols-3 gap-2 text-center text-[10px] font-semibold">
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-2 text-emerald-800">
          <span className="block text-xs font-black">{answeredCount}</span>
          Answered
        </div>
        <div className="rounded-xl border border-purple-200 bg-purple-50 p-2 text-purple-800">
          <span className="block text-xs font-black">{markedCount}</span>
          Review
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-2 text-slate-700">
          <span className="block text-xs font-black">{unattemptedCount}</span>
          Unattempted
        </div>
      </div>

      {/* Questions Numbers Grid */}
      <div className="grid flex-1 grid-cols-5 content-start gap-2.5 overflow-y-auto overscroll-contain p-1">
        {questions.map((q, idx) => {
          const isCurrent = currentIdx === idx;
          const isAnswered = !!userAnswers[q.id];
          const isMarked = markedForReview.has(q.id);

          let bgClass = 'bg-slate-100 text-slate-700 border-slate-200';
          if (isAnswered) bgClass = 'bg-emerald-600 text-white border-emerald-700';
          if (isMarked) bgClass = 'bg-purple-600 text-white border-purple-700';

          return (
            <button
              key={q.id}
              onClick={() => {
                setCurrentIdx(idx);
                if (inSheet) setShowPalette(false);
              }}
              aria-label={`Question ${idx + 1}${isAnswered ? ', answered' : ''}${isMarked ? ', marked for review' : ''}`}
              aria-current={isCurrent ? 'true' : undefined}
              className={`flex h-11 flex-col items-center justify-center rounded-xl border text-xs font-bold transition-all ${bgClass} ${
                isCurrent ? 'scale-105 ring-2 ring-nurse-600 ring-offset-2' : ''
              }`}
            >
              <span>Q{idx + 1}</span>
            </button>
          );
        })}
      </div>

      <button
        onClick={() => {
          if (inSheet) setShowPalette(false);
          setShowSubmitConfirm(true);
        }}
        className="mt-4 flex w-full items-center justify-center space-x-1.5 rounded-2xl bg-emerald-600 py-3 text-xs font-bold text-white shadow-md shadow-emerald-600/30"
      >
        <CheckCircle2 className="h-4 w-4" />
        <span>Proceed to Submit Test</span>
      </button>
    </>
  );

  return (
    <div className="relative flex min-h-[100dvh] select-none flex-col bg-slate-50 [-webkit-touch-callout:none] print:hidden">
      <ExamGuard guard={guard} watermark={watermark} />
      {/* Sticky Top Test Bar */}
      <header className="pt-safe sticky top-0 z-30 border-b border-slate-200 bg-white shadow-sm">
        <div className="mx-auto max-w-md px-4 py-2.5 md:max-w-5xl md:px-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <button
                onClick={() => setShowExitConfirm(true)}
                className="-ml-2 rounded-lg p-2 text-slate-500 hover:text-slate-800"
                title="Exit test"
                aria-label="Exit test"
              >
                <X className="h-5 w-5" />
              </button>
              <div>
                <span className="rounded bg-nurse-50 px-1.5 py-0.5 text-[10px] font-black uppercase text-nurse-700">{test.examType}</span>
                <div className="max-w-[170px] truncate text-xs font-bold text-slate-800 min-[400px]:max-w-[200px] md:max-w-md md:text-sm">
                  {test.title}
                </div>
              </div>
            </div>

            <div className="flex items-center space-x-2.5">
              {/* Timer Badge */}
              <div
                className={`flex items-center space-x-1 rounded-full px-2.5 py-1 font-mono text-xs font-bold shadow-inner ${
                  timeLeftSeconds < 180 ? 'animate-pulse bg-red-100 text-red-700' : 'bg-slate-100 text-slate-700'
                }`}
              >
                <Clock className="h-3.5 w-3.5" />
                <span>{formatTime(timeLeftSeconds)}</span>
              </div>

              {/* Question Palette Toggle */}
              <button
                onClick={() => setShowPalette(true)}
                className="rounded-lg bg-slate-100 p-2.5 text-slate-600 active:bg-slate-200 md:hidden"
                title="View Questions Palette"
                aria-label="Open question palette"
              >
                <Grid className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Progress & Quick stats bar */}
          <div className="mt-2 flex items-center justify-between border-t border-slate-100 pt-1.5 text-[11px] text-slate-500">
            <div className="flex items-center space-x-1 font-semibold text-slate-700">
              <span>Question {currentIdx + 1}</span>
              <span className="text-slate-400">/ {questions.length}</span>
            </div>

            <div className="flex items-center space-x-2.5 text-[10px]">
              <span className="font-bold text-emerald-700">● {answeredCount} Answered</span>
              <span className="font-bold text-purple-700">● {markedCount} Review</span>
              <span className="text-slate-400">● {unattemptedCount} Left</span>
            </div>
          </div>
        </div>
      </header>

      {/* Main Question Container */}
      <div className="mx-auto w-full max-w-md flex-1 md:grid md:max-w-5xl md:grid-cols-[minmax(0,1fr)_300px] md:items-start md:gap-6 md:px-6 md:py-6">
        <main className="p-4 md:p-0 md:[&_.text-xs]:text-sm md:[&_h2]:text-lg" {...swipe}>
          <div className="mb-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            {/* Metadata Badges */}
            <div className="mb-3 flex flex-wrap items-center gap-1.5">
              <span className="rounded-full bg-nurse-100 px-2 py-0.5 text-[10px] font-bold text-nurse-800">{currentQ.subject}</span>
              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">{currentQ.topic}</span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                  currentQ.level === 'Hard'
                    ? 'bg-red-100 text-red-700'
                    : currentQ.level === 'Moderate'
                      ? 'bg-amber-100 text-amber-700'
                      : 'bg-green-100 text-green-700'
                }`}
              >
                {currentQ.level}
              </span>
              <span className="ml-auto text-[9.5px] font-medium text-slate-400">+1.00 / -{test.negativeMarking}</span>
            </div>

            {/* Question Text */}
            <h2 className="text-sm font-bold leading-relaxed text-slate-900 sm:text-base">
              <span className="mr-1.5 text-nurse-700">{currentQ.qNum}.</span>
              {currentQ.question}
            </h2>
            {currentQ.imageUrl && <QuestionImage key={currentQ.id} src={currentQ.imageUrl} />}
          </div>

          {/* Options List */}
          <div className="space-y-2.5">
            {currentQ.options.map((opt) => {
              const isSelected = userAnswers[currentQ.id] === opt.id;
              return (
                <div
                  key={opt.id}
                  role="radio"
                  aria-checked={isSelected}
                  tabIndex={0}
                  onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), handleSelectOption(opt.id))}
                  onClick={() => handleSelectOption(opt.id)}
                  className={`flex cursor-pointer items-start space-x-3 rounded-2xl border p-3.5 transition-all active:scale-[0.99] ${
                    isSelected
                      ? 'border-nurse-600 bg-nurse-50 shadow-sm ring-1 ring-nurse-600'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-xl text-xs font-bold transition-colors ${
                      isSelected ? 'bg-nurse-600 text-white' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {opt.id}
                  </div>
                  <div
                    className={`pt-0.5 text-xs leading-normal sm:text-sm ${
                      isSelected ? 'font-bold text-nurse-950' : 'font-medium text-slate-800'
                    }`}
                  >
                    {opt.text}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Action button: Clear & Mark for Review */}
          <div className="mt-4 flex items-center justify-between px-1">
            <button
              onClick={toggleMarkForReview}
              className={`flex items-center space-x-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors ${
                markedForReview.has(currentQ.id)
                  ? 'border-purple-400 bg-purple-100 text-purple-700'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Bookmark className={`h-3.5 w-3.5 ${markedForReview.has(currentQ.id) ? 'fill-current' : ''}`} />
              <span>{markedForReview.has(currentQ.id) ? 'Marked for Review' : 'Mark for Review'}</span>
            </button>

            {userAnswers[currentQ.id] && (
              <button onClick={handleClearResponse} className="text-xs font-semibold text-rose-600 hover:underline">
                Clear Response
              </button>
            )}
          </div>
          <p className="mt-6 hidden text-center text-[11px] text-slate-400 [@media(hover:hover)]:md:block">
            Tip: press A–D to choose, ← → to move, M to mark for review.
          </p>
        </main>

        {/* Tablet / laptop: palette always visible beside the question */}
        <aside className="hidden md:sticky md:top-[6.5rem] md:block">
          <div className="card flex max-h-[calc(100dvh-8rem)] flex-col p-4">
            <h3 className="flex items-center space-x-1.5 border-b border-slate-100 pb-3 text-sm font-black uppercase tracking-wider text-slate-900">
              <Grid className="h-4 w-4 text-nurse-600" />
              <span>Question Palette</span>
            </h3>
            {paletteBody(false)}
          </div>
        </aside>
      </div>

      {/* Sticky Bottom Actions Bar */}
      <footer className="sticky bottom-0 z-30 border-t border-slate-200 bg-white px-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 shadow-lg">
        <div className="mx-auto max-w-md md:max-w-5xl md:px-3">
          <div className="flex items-center justify-between space-x-2">
            {/* Previous Button */}
            <button
              onClick={goPrev}
              disabled={currentIdx === 0}
              className={`flex min-h-[44px] items-center space-x-1 rounded-xl px-3 py-2.5 text-xs font-bold ${
                currentIdx === 0 ? 'cursor-not-allowed bg-slate-100 text-slate-400' : 'bg-slate-100 text-slate-700 active:bg-slate-200'
              }`}
            >
              <ChevronLeft className="h-4 w-4" />
              <span>Prev</span>
            </button>

            {/* Save & Next / Next Button */}
            {currentIdx < questions.length - 1 ? (
              <button
                onClick={goNext}
                className="flex min-h-[44px] flex-1 items-center justify-center space-x-1 rounded-xl bg-nurse-600 py-2.5 text-xs font-bold text-white shadow-md shadow-nurse-600/30 hover:bg-nurse-700 active:scale-95"
              >
                <span>Save & Next</span>
                <ChevronRight className="h-4 w-4" />
              </button>
            ) : (
              <button
                onClick={() => setShowSubmitConfirm(true)}
                className="flex min-h-[44px] flex-1 items-center justify-center space-x-1 rounded-xl bg-emerald-600 py-2.5 text-xs font-bold text-white shadow-md shadow-emerald-600/30 hover:bg-emerald-700 active:scale-95"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>Submit Test</span>
              </button>
            )}

            {/* Quick Submit Button (if not on last question) */}
            {currentIdx < questions.length - 1 && (
              <button
                onClick={() => setShowSubmitConfirm(true)}
                className="min-h-[44px] rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs font-bold text-emerald-700 active:bg-emerald-100"
              >
                Submit
              </button>
            )}
          </div>
        </div>
      </footer>

      {/* Question Palette Drawer / Modal */}
      {showPalette && (
        <div
          className="animate-fade fixed inset-0 z-50 flex items-end justify-center bg-black/60 md:hidden"
          onClick={(e) => e.target === e.currentTarget && setShowPalette(false)}
        >
          <div
            role="dialog"
            aria-label="Question palette"
            className="animate-sheet flex max-h-[85dvh] w-full max-w-md flex-col rounded-t-3xl bg-white px-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-5 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="flex items-center space-x-1.5 text-sm font-black uppercase tracking-wider text-slate-900">
                <Grid className="h-4 w-4 text-nurse-600" />
                <span>Question Palette</span>
              </h3>
              <button
                onClick={() => setShowPalette(false)}
                className="rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {paletteBody(true)}
          </div>
        </div>
      )}

      {/* Submit Confirmation Dialog */}
      {showSubmitConfirm && (
        <div role="dialog" aria-modal="true" className="animate-fade fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-sm space-y-4 rounded-3xl border border-slate-100 bg-white p-5 text-center shadow-2xl">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
              <CheckCircle2 className="h-6 w-6" />
            </div>

            <div>
              <h3 className="text-base font-black text-slate-900">Submit Test Now?</h3>
              <p className="mt-1 text-xs text-slate-500">Your rank and detailed explanations will be ready as soon as you submit.</p>
            </div>

            {/* Test Summary Box */}
            <div className="space-y-1.5 rounded-2xl border border-slate-200 bg-slate-50 p-3 text-left text-xs">
              <div className="flex justify-between text-slate-600">
                <span>Total Questions:</span>
                <span className="font-bold text-slate-900">{questions.length}</span>
              </div>
              <div className="flex justify-between text-emerald-600">
                <span>Answered:</span>
                <span className="font-bold">{answeredCount}</span>
              </div>
              <div className="flex justify-between text-purple-600">
                <span>Marked for Review:</span>
                <span className="font-bold">{markedCount}</span>
              </div>
              <div className="flex justify-between text-slate-500">
                <span>Unattempted:</span>
                <span className="font-bold">{unattemptedCount}</span>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-1 text-slate-500">
                <span>Time Remaining:</span>
                <span className="font-mono font-bold text-nurse-800">{formatTime(timeLeftSeconds)}</span>
              </div>
            </div>

            <div className="flex space-x-2 pt-1">
              <button
                onClick={() => setShowSubmitConfirm(false)}
                className="min-h-[44px] flex-1 rounded-xl border border-slate-300 py-2.5 text-xs font-bold text-slate-700 active:bg-slate-100"
              >
                Resume Test
              </button>
              <button
                onClick={handleFinalSubmit}
                disabled={submitting}
                className="min-h-[44px] flex-1 rounded-xl bg-emerald-600 py-2.5 text-xs font-bold text-white shadow-md shadow-emerald-600/30 hover:bg-emerald-700 active:scale-95 disabled:opacity-60"
              >
                Yes, Submit
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Exit Confirmation Dialog */}
      {showExitConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-sm space-y-3 rounded-3xl bg-white p-5 text-center shadow-2xl">
            <h3 className="text-base font-black text-slate-900">Leave this test?</h3>
            <p className="text-xs text-slate-500">Your answers will not be saved and this attempt will be cancelled.</p>
            <div className="flex space-x-2 pt-1">
              <button
                onClick={() => setShowExitConfirm(false)}
                className="min-h-[44px] flex-1 rounded-xl border border-slate-300 py-2.5 text-xs font-bold text-slate-700"
              >
                Continue Test
              </button>
              <button onClick={onExitTest} className="min-h-[44px] flex-1 rounded-xl bg-rose-600 py-2.5 text-xs font-bold text-white">
                Yes, Leave
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Submitting overlay */}
      {submitting && (
        <div className="fixed inset-0 z-[60] flex flex-col items-center justify-center gap-2 bg-white/80 text-sm font-bold text-nurse-800">
          <Loader2 className="h-6 w-6 animate-spin" />
          Submitting your answers…
        </div>
      )}
    </div>
  );
}
