import { useState, useEffect } from 'react';
import { useSwipe, useKeys } from '../../lib/gestures';
import QuestionImage from '../../components/QuestionImage';
import { ArrowLeft, CheckCircle2, XCircle, MinusCircle, ChevronLeft, ChevronRight, Sparkles, Lightbulb, Stethoscope } from 'lucide-react';

export default function DetailedSolutionView({
  questions,
  userAnswers = {},
  negativeMarking = 0.33,
  brandLine = 'NURSE SATHI • AIIMS TARGET HIGH',
  helpline = '',
  onBackToResult,
}) {
  const [currentIdx, setCurrentIdx] = useState(0);
  const [filterMode, setFilterMode] = useState('all'); // 'all', 'incorrect', 'correct', 'unattempted'

  // Categorize questions
  const filteredQuestions = questions.filter((q) => {
    const studentAns = userAnswers[q.id];
    if (filterMode === 'correct') return studentAns === q.correctAnswer;
    if (filterMode === 'incorrect') return studentAns && studentAns !== q.correctAnswer;
    if (filterMode === 'unattempted') return !studentAns;
    return true; // 'all'
  });

  const activeQuestion = filteredQuestions[currentIdx] || questions[0];
  const originalQIndex = questions.findIndex((q) => q.id === activeQuestion?.id);

  const studentAns = userAnswers[activeQuestion?.id];
  const isCorrect = studentAns === activeQuestion?.correctAnswer;
  const isUnattempted = !studentAns;

  const goPrev = () => setCurrentIdx((p) => Math.max(0, p - 1));
  const goNext = () => setCurrentIdx((p) => Math.min(filteredQuestions.length - 1, p + 1));
  const swipe = useSwipe({ onLeft: goNext, onRight: goPrev });
  useKeys({ ArrowLeft: goPrev, ArrowRight: goNext });

  // Bring the new question into view when moving between questions
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [currentIdx, filterMode]);

  return (
    <div className="shell max-w-md space-y-3 pb-[calc(6rem+env(safe-area-inset-bottom))] pt-2 md:max-w-2xl md:pt-5 lg:max-w-2xl" {...swipe}>
      {/* Top Header bar with Back button & Exam Info */}
      <div className="sticky top-[calc(env(safe-area-inset-top)+4rem)] z-20 flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
        <div className="flex items-center space-x-2">
          <button
            onClick={onBackToResult}
            className="rounded-xl bg-slate-100 p-1.5 text-slate-700 transition-all hover:bg-slate-200 active:scale-95"
            title="Back to Scorecard"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div>
            <h3 className="text-xs font-black leading-tight text-slate-900">Detailed Solutions & Notes</h3>
            <span className="text-[10px] font-semibold text-nurse-600">NORCET / PGI Standard Explanations</span>
          </div>
        </div>

        {/* Question Counter */}
        <span className="rounded-full bg-nurse-100 px-2.5 py-1 text-xs font-bold text-nurse-800">
          Q {originalQIndex + 1} of {questions.length}
        </span>
      </div>

      {/* Filter Tabs for quick revision */}
      <div className="no-scrollbar flex items-center space-x-1.5 overflow-x-auto pb-1 text-[11px] font-bold">
        <button
          onClick={() => {
            setFilterMode('all');
            setCurrentIdx(0);
          }}
          className={`shrink-0 rounded-full border px-3 py-1.5 transition-colors ${
            filterMode === 'all'
              ? 'border-nurse-800 bg-nurse-800 text-white shadow-sm'
              : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
          }`}
        >
          All ({questions.length})
        </button>
        <button
          onClick={() => {
            setFilterMode('incorrect');
            setCurrentIdx(0);
          }}
          className={`flex shrink-0 items-center space-x-1 rounded-full border px-3 py-1.5 transition-colors ${
            filterMode === 'incorrect'
              ? 'border-rose-600 bg-rose-600 text-white shadow-sm'
              : 'border-rose-200 bg-white text-rose-600 hover:bg-rose-50'
          }`}
        >
          <span>Incorrect</span>
          <span className="rounded-full bg-rose-100 px-1.5 text-[9px] text-rose-800">
            {questions.filter((q) => userAnswers[q.id] && userAnswers[q.id] !== q.correctAnswer).length}
          </span>
        </button>
        <button
          onClick={() => {
            setFilterMode('correct');
            setCurrentIdx(0);
          }}
          className={`flex shrink-0 items-center space-x-1 rounded-full border px-3 py-1.5 transition-colors ${
            filterMode === 'correct'
              ? 'border-emerald-600 bg-emerald-600 text-white shadow-sm'
              : 'border-emerald-200 bg-white text-emerald-700 hover:bg-emerald-50'
          }`}
        >
          <span>Correct</span>
          <span className="rounded-full bg-emerald-100 px-1.5 text-[9px] text-emerald-800">
            {questions.filter((q) => userAnswers[q.id] === q.correctAnswer).length}
          </span>
        </button>
        <button
          onClick={() => {
            setFilterMode('unattempted');
            setCurrentIdx(0);
          }}
          className={`shrink-0 rounded-full border px-3 py-1.5 transition-colors ${
            filterMode === 'unattempted'
              ? 'border-slate-700 bg-slate-700 text-white'
              : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
          }`}
        >
          Skipped ({questions.filter((q) => !userAnswers[q.id]).length})
        </button>
      </div>

      {/* Student Status Indicator on this Question */}
      <div
        className={`flex items-center justify-between rounded-2xl border p-2.5 text-xs ${
          isCorrect
            ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
            : isUnattempted
              ? 'border-slate-200 bg-slate-100 text-slate-700'
              : 'border-rose-200 bg-rose-50 text-rose-800'
        }`}
      >
        <div className="flex items-center space-x-2">
          {isCorrect && <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />}
          {!isCorrect && !isUnattempted && <XCircle className="h-4 w-4 shrink-0 text-rose-600" />}
          {isUnattempted && <MinusCircle className="h-4 w-4 shrink-0 text-slate-500" />}
          <span className="font-semibold">
            {isCorrect
              ? 'You answered correctly (+1.00 mark)'
              : isUnattempted
                ? 'You did not attempt this question (0 marks)'
                : `Your answer: ${studentAns} — wrong (-${negativeMarking} marks)`}
          </span>
        </div>
      </div>

      {/* MAIN QUESTION & EXPLANATION CARD (EXACT REPLICA OF REFERENCE IMAGES 2-5) */}
      <div className="space-y-4 rounded-3xl border border-slate-200 bg-white p-4 shadow-md sm:p-5 md:p-7 md:[&_.text-xs]:text-sm md:[&_h2]:text-lg">
        {/* 1. Question Number & Title with red accent and star */}
        <div>
          <h2 className="flex items-start text-sm font-extrabold leading-snug text-[#991b1b] sm:text-base">
            <span className="mr-1.5 text-base">{activeQuestion.qNum}.</span>
            <span>{activeQuestion.question}</span>
            <span className="ml-1 shrink-0 text-amber-500">★</span>
          </h2>

          {/* Exam Tag line in italics */}
          <div className="mt-1 text-[11px] font-medium italic text-[#991b1b]/80">({activeQuestion.exam})</div>
          {activeQuestion.imageUrl && <QuestionImage key={activeQuestion.id} src={activeQuestion.imageUrl} />}
        </div>

        {/* 2. Metadata Badges (Subject, Topic, Level) */}
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          <div className="rounded-md border border-[#bae6fd] bg-[#e0f2fe] px-2.5 py-0.5 text-[10.5px] font-bold text-[#0369a1]">
            <span className="mr-1 uppercase opacity-75">SUBJECT</span>
            <span>{activeQuestion.subject}</span>
          </div>

          <div className="rounded-md border border-[#bbf7d0] bg-[#f0fdf4] px-2.5 py-0.5 text-[10.5px] font-bold text-[#15803d]">
            <span className="mr-1 uppercase opacity-75">TOPIC</span>
            <span>{activeQuestion.topic}</span>
          </div>

          <div
            className={`rounded-md border px-2.5 py-0.5 text-[10.5px] font-bold ${
              activeQuestion.level === 'Hard'
                ? 'border-[#fecaca] bg-[#fee2e2] text-[#b91c1c]'
                : activeQuestion.level === 'Moderate'
                  ? 'border-[#fed7aa] bg-[#ffedd5] text-[#c2410c]'
                  : 'border-[#fef08a] bg-[#fef9c3] text-[#a16207]'
            }`}
          >
            <span className="mr-1 uppercase opacity-75">LEVEL</span>
            <span>{activeQuestion.level}</span>
          </div>
        </div>

        {/* 3. Options List with visual correctness indicators */}
        <div className="grid grid-cols-1 gap-2 pt-1 sm:grid-cols-2">
          {activeQuestion.options.map((opt) => {
            const isThisCorrect = opt.id === activeQuestion.correctAnswer;
            const isStudentChosen = studentAns === opt.id;

            let borderStyle = 'border-slate-200 bg-white text-slate-800';
            if (isThisCorrect) {
              borderStyle = 'border-emerald-500 bg-emerald-50 text-emerald-950 font-bold ring-1 ring-emerald-500';
            } else if (isStudentChosen && !isThisCorrect) {
              borderStyle = 'border-rose-400 bg-rose-50 text-rose-950 line-through opacity-85';
            }

            return (
              <div
                key={opt.id}
                className={`flex items-center space-x-2.5 rounded-xl border p-2.5 text-xs transition-colors ${borderStyle}`}
              >
                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-xs font-black ${
                    isThisCorrect ? 'bg-emerald-600 text-white' : isStudentChosen ? 'bg-rose-600 text-white' : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {opt.id}
                </span>
                <span className="flex-1 leading-snug">{opt.text}</span>
                {isThisCorrect && <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />}
                {isStudentChosen && !isThisCorrect && <XCircle className="h-4 w-4 shrink-0 text-rose-500" />}
              </div>
            );
          })}
        </div>

        {/* 4. Highlighted Answer Banner */}
        <div className="rounded-t-lg border-b-2 border-[#1d4ed8] bg-[#eff6ff] p-2">
          <div className="flex items-center space-x-1.5 text-xs font-black text-[#1e40af] sm:text-sm">
            <span>Answer ➜</span>
            <span className="underline decoration-2 underline-offset-4">
              {activeQuestion.correctAnswer}. {activeQuestion.options.find((o) => o.id === activeQuestion.correctAnswer)?.text}
            </span>
          </div>
        </div>

        {/* 5. EXPLANATION Section */}
        <div className="space-y-2 pt-1">
          <h4 className="flex items-center space-x-1 text-xs font-black uppercase tracking-wider text-[#0e7490]">
            <span>EXPLANATION</span>
          </h4>
          <ul className="space-y-2 pl-1 text-xs leading-relaxed text-slate-800">
            {(activeQuestion.explanation || []).map((point, idx) => (
              <li key={idx} className="flex items-start space-x-2">
                <span className="mt-0.5 text-sm font-black leading-none text-[#0284c7]">•</span>
                <span>{point}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* 6. WHY THE OTHER OPTIONS ARE WRONG Section */}
        {activeQuestion.whyOtherOptionsWrong && activeQuestion.whyOtherOptionsWrong.length > 0 && (
          <div className="space-y-2.5 border-t border-slate-100 pt-2">
            <h4 className="text-xs font-black uppercase tracking-wider text-[#0e7490]">WHY THE OTHER OPTIONS ARE WRONG</h4>

            <div className="space-y-2 pl-1 text-xs text-slate-800">
              {activeQuestion.whyOtherOptionsWrong.map((item, idx) => (
                <div key={idx} className="flex items-start space-x-2 leading-relaxed">
                  <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-rose-100 text-[10px] font-black text-rose-700">
                    {item.option}
                  </span>
                  <div>
                    <strong className="font-bold text-slate-900">{item.title} : </strong>
                    <span>{item.text}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 7. Special Callout Cards: PRIORITY NURSING TIP & EXAM TIP */}
        <div className="grid grid-cols-1 gap-2.5 pt-2">
          {/* 🟢 Priority Nursing Tip */}
          {activeQuestion.priorityNursingTip && (
            <div className="shadow-xs rounded-r-2xl border-l-4 border-[#059669] bg-[#ecfdf5] p-3">
              <div className="mb-1 flex items-center space-x-1.5 text-[11px] font-black uppercase tracking-wider text-[#065f46]">
                <Stethoscope className="h-3.5 w-3.5" />
                <span>PRIORITY NURSING TIP</span>
              </div>
              <p className="text-xs font-medium leading-relaxed text-[#064e3b]">{activeQuestion.priorityNursingTip}</p>
            </div>
          )}

          {/* 🟡 Exam Tip */}
          {activeQuestion.examTip && (
            <div className="shadow-xs rounded-r-2xl border-l-4 border-[#d97706] bg-[#fffbeb] p-3">
              <div className="mb-1 flex items-center space-x-1.5 text-[11px] font-black uppercase tracking-wider text-[#92400e]">
                <Lightbulb className="h-3.5 w-3.5" />
                <span>EXAM TIP</span>
              </div>
              <p className="text-xs font-medium leading-relaxed text-[#78350f]">{activeQuestion.examTip}</p>
            </div>
          )}
        </div>

        {/* 8. HIGH-YIELD KEY POINTS Section */}
        {activeQuestion.highYieldKeyPoints && activeQuestion.highYieldKeyPoints.length > 0 && (
          <div className="space-y-2 border-t border-slate-100 pt-3">
            <h4 className="flex items-center space-x-1.5 text-xs font-black uppercase tracking-wider text-[#0e7490]">
              <Sparkles className="h-3.5 w-3.5 text-amber-500" />
              <span>HIGH-YIELD KEY POINTS</span>
            </h4>
            <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3">
              <ul className="grid grid-cols-1 gap-2 text-xs text-slate-800">
                {activeQuestion.highYieldKeyPoints.map((pt, idx) => (
                  <li key={idx} className="flex items-start space-x-2">
                    <span className="mt-1 font-black leading-none text-[#0284c7]">•</span>
                    <span className="leading-relaxed">{pt}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}

        {/* Footer Brand Watermark like Image 2 */}
        <div className="flex flex-col items-center justify-between border-t border-slate-200 pt-3 text-[10px] font-medium text-slate-500 sm:flex-row">
          <div className="font-bold text-nurse-800">{brandLine}</div>
          <div className="mt-1 text-slate-400 sm:mt-0">
            {helpline && (
              <>
                Helpline: <span className="font-semibold text-nurse-700">{helpline}</span> |{' '}
              </>
            )}
            Your Success, Our Mission
          </div>
        </div>
      </div>

      {/* Sticky Bottom Question Navigator */}
      <div className="fixed bottom-0 left-0 right-0 z-30 border-t border-slate-200 bg-white/95 px-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 shadow-xl backdrop-blur-md">
        <div className="mx-auto flex max-w-md items-center justify-between space-x-2 md:max-w-2xl">
          <button
            onClick={goPrev}
            disabled={currentIdx === 0}
            aria-label="Previous question"
            className={`flex min-h-[44px] items-center space-x-1 rounded-xl px-3 py-2.5 text-xs font-bold ${
              currentIdx === 0 ? 'cursor-not-allowed bg-slate-100 text-slate-400' : 'bg-slate-100 text-slate-700 active:bg-slate-200'
            }`}
          >
            <ChevronLeft className="h-4 w-4" />
            <span>Previous</span>
          </button>

          <button
            onClick={onBackToResult}
            className="min-h-[44px] flex-1 rounded-xl bg-nurse-800 py-2.5 text-center text-xs font-bold text-white shadow-md hover:bg-nurse-900 active:scale-95"
          >
            Back to Scorecard & Rank
          </button>

          <button
            onClick={goNext}
            disabled={currentIdx === filteredQuestions.length - 1}
            aria-label="Next question"
            className={`flex min-h-[44px] items-center space-x-1 rounded-xl px-3 py-2.5 text-xs font-bold ${
              currentIdx === filteredQuestions.length - 1
                ? 'cursor-not-allowed bg-slate-100 text-slate-400'
                : 'bg-slate-100 text-slate-700 active:bg-slate-200'
            }`}
          >
            <span>Next</span>
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
