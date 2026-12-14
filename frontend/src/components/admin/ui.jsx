import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { X, Check, AlertCircle, Trash2, Plus } from 'lucide-react';

// ---------- Toast messages ----------
const ToastCtx = createContext(() => {});
export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const show = useCallback((text, type = 'ok') => {
    const id = Math.random();
    setToasts((t) => [...t, { id, text, type }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3500);
  }, []);
  return (
    <ToastCtx.Provider value={show}>
      {children}
      <div
        aria-live="polite"
        className="fixed inset-x-3 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-[100] flex flex-col items-center space-y-2 sm:inset-x-auto sm:right-4 sm:items-end"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`animate-sheet flex max-w-sm items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white shadow-lg ${t.type === 'error' ? 'bg-rose-600' : 'bg-slate-900'}`}
          >
            {t.type === 'error' ? <AlertCircle className="h-4 w-4" /> : <Check className="h-4 w-4 text-emerald-400" />}
            {t.text}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}
export const useToast = () => useContext(ToastCtx);

// ---------- Modal ----------
export function Modal({ title, onClose, children, wide = false }) {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && closeRef.current();
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, []);
  // Phones: full-screen sheet. Tablets and up: centred dialog.
  return (
    <div
      className="animate-fade fixed inset-0 z-50 flex items-end justify-center overflow-y-auto overscroll-contain bg-slate-900/50 sm:items-start sm:p-6"
      onMouseDown={(e) => e.target === e.currentTarget && closeRef.current()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`animate-sheet flex min-h-[100dvh] w-full flex-col bg-white shadow-2xl sm:my-auto sm:min-h-0 sm:rounded-2xl ${wide ? 'sm:max-w-3xl' : 'sm:max-w-lg'}`}
      >
        <div className="pt-safe sticky top-0 z-10 flex items-center justify-between border-b border-slate-100 bg-white px-5 py-3 sm:rounded-t-2xl">
          <h3 className="text-base font-black text-slate-900">{title}</h3>
          <button
            onClick={() => closeRef.current()}
            className="-mr-2 rounded-full p-2.5 text-slate-400 hover:bg-slate-100"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="flex-1 p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">{children}</div>
      </div>
    </div>
  );
}

// ---------- Form fields ----------
export function Field({ label, hint, children, className = '' }) {
  return (
    <div className={className}>
      {label && <label className="label">{label}</label>}
      {children}
      {hint && <p className="mt-1 text-[11px] text-slate-400">{hint}</p>}
    </div>
  );
}

export function Toggle({ checked, onChange, label }) {
  return (
    <label className="flex cursor-pointer select-none items-center gap-2 text-sm font-semibold text-slate-700">
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative h-5 w-9 rounded-full transition ${checked ? 'bg-nurse-600' : 'bg-slate-300'}`}
      >
        <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${checked ? 'left-[18px]' : 'left-0.5'}`} />
      </button>
      {label}
    </label>
  );
}

// A list of short texts, one per line.
export function LinesInput({ value = [], onChange, rows = 4, placeholder }) {
  const [text, setText] = useState(value.join('\n'));
  useEffect(() => {
    if (
      text
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean)
        .join('\n') !== value.join('\n')
    )
      setText(value.join('\n'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value.join('\n')]);
  return (
    <textarea
      className="input font-normal"
      rows={rows}
      placeholder={placeholder}
      value={text}
      onChange={(e) => {
        setText(e.target.value);
        onChange(
          e.target.value
            .split('\n')
            .map((s) => s.trim())
            .filter(Boolean)
        );
      }}
    />
  );
}

// Comma separated tags.
export function TagsInput({ value = [], onChange, placeholder = 'tag one, tag two' }) {
  const [text, setText] = useState(value.join(', '));
  return (
    <input
      className="input"
      placeholder={placeholder}
      value={text}
      onChange={(e) => {
        setText(e.target.value);
        onChange(
          e.target.value
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        );
      }}
    />
  );
}

// Editable list of {label, url} links.
export function LinksEditor({ value = [], onChange }) {
  const update = (i, k, v) => onChange(value.map((l, j) => (j === i ? { ...l, [k]: v } : l)));
  return (
    <div className="space-y-2">
      {value.map((l, i) => (
        <div key={i} className="flex flex-wrap gap-2 rounded-xl border border-slate-100 p-2 sm:flex-nowrap sm:border-0 sm:p-0">
          <input
            className="input w-full shrink-0 sm:w-1/3"
            placeholder="Label (e.g. Apply online)"
            value={l.label}
            onChange={(e) => update(i, 'label', e.target.value)}
          />
          <input
            className="input w-0 min-w-0 flex-1"
            inputMode="url"
            placeholder="https://…"
            value={l.url}
            onChange={(e) => update(i, 'url', e.target.value)}
          />
          <button
            type="button"
            onClick={() => onChange(value.filter((_, j) => j !== i))}
            className="rounded-xl px-2 text-rose-600 hover:bg-rose-50"
            aria-label="Remove link"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      ))}
      {value.length < 10 && (
        <button type="button" onClick={() => onChange([...value, { label: '', url: '' }])} className="btn-light px-3 py-1.5 text-xs">
          <Plus className="h-3.5 w-3.5" /> Add link
        </button>
      )}
    </div>
  );
}

// Delete button that asks once more before doing it (no browser popups).
export function ConfirmButton({ onConfirm, children = 'Delete', className = '', confirmText = 'Sure?' }) {
  const [ask, setAsk] = useState(false);
  useEffect(() => {
    if (!ask) return;
    const t = setTimeout(() => setAsk(false), 3000);
    return () => clearTimeout(t);
  }, [ask]);
  return (
    <button
      type="button"
      onClick={() => (ask ? (setAsk(false), onConfirm()) : setAsk(true))}
      className={`min-h-[36px] rounded-lg px-2.5 py-1 text-xs font-bold transition ${ask ? 'bg-rose-600 text-white' : 'text-rose-600 hover:bg-rose-50'} ${className}`}
    >
      {ask ? confirmText : children}
    </button>
  );
}

export function Pager({ page, total, limit, onPage }) {
  const pages = Math.max(1, Math.ceil(total / limit));
  if (pages <= 1) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 pt-3 text-xs text-slate-500">
      <span>
        Page {page} of {pages} • {total.toLocaleString('en-IN')} total
      </span>
      <div className="flex gap-2">
        <button disabled={page <= 1} onClick={() => onPage(page - 1)} className="btn-light px-3 py-1 text-xs">
          Previous
        </button>
        <button disabled={page >= pages} onClick={() => onPage(page + 1)} className="btn-light px-3 py-1 text-xs">
          Next
        </button>
      </div>
    </div>
  );
}

export function PageTitle({ title, sub, action }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-lg font-black text-slate-900 sm:text-xl">{title}</h1>
        {sub && <p className="text-sm text-slate-500">{sub}</p>}
      </div>
      {action}
    </div>
  );
}

export function Badge({ children, color = 'slate' }) {
  const c = {
    slate: 'bg-slate-100 text-slate-600',
    green: 'bg-emerald-100 text-emerald-700',
    red: 'bg-rose-100 text-rose-700',
    amber: 'bg-amber-100 text-amber-800',
    blue: 'bg-nurse-100 text-nurse-800',
  }[color];
  return <span className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${c}`}>{children}</span>;
}
