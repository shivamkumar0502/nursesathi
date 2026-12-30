import { Link } from 'react-router-dom';
import { install, useInstall } from '../lib/pwa';

// Home page strip. Hidden inside the installed app and the Play Store app.
export default function InstallBanner() {
  const { canInstall, installed } = useInstall();
  if (installed) return null;
  const cls =
    'inline-flex min-h-[44px] shrink-0 items-center rounded-xl bg-amber-400 px-4 text-sm font-extrabold text-nurse-950 active:scale-95';
  return (
    <section className="flex items-center gap-3 rounded-2xl bg-nurse-900 p-4 text-white md:p-5">
      <img src="/icon-192.png?v=2" alt="" className="h-12 w-12 shrink-0 rounded-xl bg-white" loading="lazy" />
      <div className="min-w-0 flex-1">
        <h3 className="text-sm font-black leading-tight md:text-base">Keep Nurse Sathi on your phone</h3>
        <p className="mt-0.5 text-xs text-nurse-200 md:text-sm">Open tests in one tap and get job alerts.</p>
      </div>
      {canInstall ? (
        <button type="button" onClick={install} className={cls}>
          Install app
        </button>
      ) : (
        <Link to="/app" className={cls}>
          Install app
        </Link>
      )}
    </section>
  );
}
