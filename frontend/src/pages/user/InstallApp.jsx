import { CheckCircle2, Download } from 'lucide-react';
import PushToggle from '../../components/PushToggle';
import { useTitle } from '../../lib/hooks';
import { install, useInstall } from '../../lib/pwa';

const GUIDES = [
  {
    title: 'Android phone or tablet',
    steps: ['Open nursesathi.in in Chrome.', 'Tap the three dots at the top right.', 'Choose “Install app” or “Add to Home screen”.'],
  },
  {
    title: 'iPhone or iPad',
    steps: [
      'Open nursesathi.in in Safari.',
      'Tap the Share button (the square with an arrow).',
      'Choose “Add to Home Screen”, then tap Add.',
      'For notifications, open the app, tap the bell and turn them on.',
    ],
  },
  { title: 'Computer', steps: ['Open nursesathi.in in Chrome or Edge.', 'Click the install icon at the right of the address bar.'] },
];

export default function InstallApp() {
  useTitle('Install the app');
  const { canInstall, installed } = useInstall();

  return (
    <div className="page">
      <div className="mx-auto max-w-3xl space-y-6">
        <header className="hero-3d rounded-3xl px-5 py-8 text-white sm:px-8 sm:py-10">
          <img src="/icon-192.png?v=2" alt="" className="h-16 w-16 rounded-2xl bg-white" />
          <h1 className="mt-4 font-display text-3xl font-extrabold tracking-tight sm:text-4xl">Nurse Sathi app</h1>
          <p className="mt-3 max-w-xl text-[15px] leading-7 text-nurse-100">
            The app installs straight from this website. It takes very little space and updates by itself.
          </p>
          {installed ? (
            <p className="mt-5 inline-flex items-center gap-2 text-sm font-bold text-emerald-300">
              <CheckCircle2 className="h-5 w-5" /> The app is installed on this device.
            </p>
          ) : (
            canInstall && (
              <button
                type="button"
                onClick={install}
                className="mt-5 inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-amber-400 px-6 text-sm font-extrabold text-nurse-950 active:scale-95"
              >
                <Download className="h-5 w-5" /> Install app
              </button>
            )
          )}
        </header>

        <PushToggle />

        {!installed &&
          GUIDES.map((g) => (
            <section key={g.title} className="card p-5">
              <h2 className="font-display text-lg font-extrabold text-slate-900">{g.title}</h2>
              <ol className="mt-3 list-decimal space-y-2 pl-5 text-[15px] leading-6 text-slate-700 marker:font-bold marker:text-nurse-600">
                {g.steps.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ol>
            </section>
          ))}
      </div>
    </div>
  );
}
