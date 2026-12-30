import { useEffect, useState } from 'react';
import { BellRing } from 'lucide-react';
import { pushStatus, turnOffPush, turnOnPush } from '../lib/pwa';

// Turns phone notifications on and off. `compact` is the row inside the bell list.
export default function PushToggle({ compact = false }) {
  const [status, setStatus] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    pushStatus()
      .catch(() => 'unavailable')
      .then((s) => alive && setStatus(s));
    return () => {
      alive = false;
    };
  }, []);

  if (!status || status === 'hidden' || (compact && status !== 'off' && !error)) return null;

  const change = async () => {
    setBusy(true);
    setError('');
    try {
      setStatus(await (status === 'on' ? turnOffPush() : turnOnPush()));
    } catch (e) {
      console.warn('Notifications:', e);
      setError('Could not change notifications. Check your internet and try again.');
    } finally {
      setBusy(false);
    }
  };

  const text = {
    on: 'Notifications are on for this device.',
    off: 'Get job alerts, new classes and announcements as phone notifications.',
    blocked: 'Notifications are blocked. Allow them for Nurse Sathi in your browser or phone settings, then open this page again.',
    unavailable: 'This browser cannot show notifications. On iPhone, install the app first and open this page inside it.',
  }[status];

  return (
    <div className={compact ? 'border-b border-slate-100 bg-nurse-50 px-4 py-2.5' : 'card p-4 sm:p-5'}>
      <div className="flex items-center gap-3">
        <BellRing className="h-5 w-5 shrink-0 text-nurse-600" aria-hidden="true" />
        <p className={`min-w-0 flex-1 font-medium text-slate-700 ${compact ? 'text-xs' : 'text-sm'}`}>{text}</p>
        {(status === 'on' || status === 'off') && (
          <button
            type="button"
            onClick={change}
            disabled={busy}
            className="min-h-[40px] shrink-0 rounded-xl bg-nurse-700 px-4 text-xs font-bold text-white active:scale-95 disabled:opacity-60"
          >
            {busy ? 'Wait…' : status === 'on' ? 'Turn off' : 'Turn on'}
          </button>
        )}
      </div>
      {error && (
        <p role="alert" className="mt-2 text-xs font-semibold text-rose-700">
          {error}
        </p>
      )}
    </div>
  );
}
