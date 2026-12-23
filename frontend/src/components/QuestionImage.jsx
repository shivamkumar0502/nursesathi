import { useState } from 'react';
import { createPortal } from 'react-dom';
import { ImageOff, X, ZoomIn } from 'lucide-react';
import { fileUrl } from '../lib/api';

// Picture that belongs to a question. Tap to see it full screen.
export default function QuestionImage({ src }) {
  const [state, setState] = useState('loading'); // loading | ready | error
  const [tries, setTries] = useState(0);
  const [zoom, setZoom] = useState(false);
  const url = fileUrl(src);
  // Swipes on the full-screen image must not change the question behind it
  const stop = (e) => e.stopPropagation();

  if (state === 'error')
    return (
      <button
        type="button"
        onClick={() => {
          setTries(tries + 1);
          setState('loading');
        }}
        className="mt-3 flex w-full flex-col items-center gap-1 rounded-xl border border-dashed border-rose-300 bg-rose-50 p-5 text-xs font-bold text-rose-700"
      >
        <ImageOff className="h-5 w-5" />
        Image did not load. Tap to try again.
      </button>
    );

  return (
    <>
      <button
        type="button"
        onClick={() => setZoom(true)}
        aria-label="Open question image full screen"
        className="relative mt-3 block w-full overflow-hidden rounded-xl border border-slate-200 bg-white"
      >
        {state === 'loading' && <span className="skeleton block h-44 w-full" />}
        <img
          key={tries}
          src={url}
          alt="Figure for this question"
          draggable={false}
          onLoad={() => setState('ready')}
          onError={() => setState('error')}
          className={`mx-auto max-h-72 w-full object-contain ${state === 'loading' ? 'absolute inset-0 opacity-0' : ''}`}
        />
        <span className="absolute bottom-2 right-2 rounded-lg bg-black/60 p-1.5 text-white">
          <ZoomIn className="h-4 w-4" />
        </span>
      </button>
      {zoom &&
        createPortal(
          <div
            role="dialog"
            aria-label="Question image"
            onClick={() => setZoom(false)}
            onTouchStart={stop}
            onTouchEnd={stop}
            className="fixed inset-0 z-[42] flex select-none items-center justify-center bg-black/90 p-3 print:hidden"
          >
            <img src={url} alt="Figure for this question" draggable={false} className="max-h-full max-w-full bg-white object-contain" />
            <button type="button" aria-label="Close image" className="absolute right-3 top-[calc(env(safe-area-inset-top)+0.75rem)] rounded-full bg-white p-2.5 text-slate-900">
              <X className="h-5 w-5" />
            </button>
          </div>,
          document.body
        )}
    </>
  );
}
