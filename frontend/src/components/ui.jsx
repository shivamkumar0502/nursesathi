import { Component } from 'react';
import { Loader2, AlertCircle, Inbox, WifiOff, RefreshCw } from 'lucide-react';
import { useOnline } from '../lib/hooks';

export function Loader({ text = 'Loading…' }) {
  return (
    <div role="status" className="flex items-center justify-center gap-2 py-10 text-sm font-medium text-slate-500">
      <Loader2 className="h-4 w-4 animate-spin text-nurse-600" />
      {text}
    </div>
  );
}

export function ErrorBox({ message, onRetry }) {
  return (
    <div role="alert" className="flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="flex-1">
        <div className="font-semibold">{message}</div>
        {onRetry && (
          <button onClick={onRetry} className="mt-1 inline-flex min-h-[32px] items-center gap-1 font-bold underline">
            <RefreshCw className="h-3 w-3" /> Try again
          </button>
        )}
      </div>
    </div>
  );
}

export function Empty({ title, text, children }) {
  return (
    <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center md:col-span-full">
      <Inbox className="mx-auto h-8 w-8 text-slate-300" />
      <div className="mt-2 text-sm font-bold text-slate-700">{title}</div>
      {text && <p className="mt-1 text-xs text-slate-500">{text}</p>}
      {children && <div className="mt-3">{children}</div>}
    </div>
  );
}

// Grey placeholder cards shown while a list loads (feels faster than a spinner).
export function CardSkeleton({ count = 3, className = 'h-44' }) {
  return Array.from({ length: count }, (_, i) => (
    <div key={i} className={`card space-y-3 p-4 ${className}`} aria-hidden="true">
      <div className="skeleton h-4 w-24" />
      <div className="skeleton h-5 w-3/4" />
      <div className="skeleton h-3 w-1/2" />
      <div className="skeleton h-10 w-full" />
    </div>
  ));
}

export function OfflineBanner() {
  const online = useOnline();
  if (online) return null;
  return (
    <div
      role="status"
      className="flex items-center justify-center gap-2 bg-slate-900 px-3 py-1.5 text-center text-[11px] font-semibold text-white"
    >
      <WifiOff className="h-3.5 w-3.5" /> You are offline. Some things may not load until you reconnect.
    </div>
  );
}

// Catches a crash in any page and shows a friendly screen instead of a blank page.
export class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error) {
    return { error };
  }
  componentDidCatch(error, info) {
    console.error('Page crashed:', error, info?.componentStack);
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <div className="text-4xl">🩺</div>
        <h1 className="mt-3 text-lg font-black text-slate-900">Something went wrong</h1>
        <p className="mt-1 text-sm text-slate-500">Please reload the page. If it keeps happening, tell the admin.</p>
        <button onClick={() => window.location.reload()} className="btn-primary mt-5">
          <RefreshCw className="h-4 w-4" /> Reload
        </button>
      </div>
    );
  }
}
