import { useSearchParams } from 'react-router-dom';
import { useSite } from '../../lib/site';
import { examCategories, testInCategory } from '../../lib/exams';
import { useApi, useTitle } from '../../lib/hooks';
import TestCard from '../../components/TestCard';
import { ErrorBox, Empty, CardSkeleton } from '../../components/ui';

export default function Tests() {
  const { site } = useSite();
  const [params, setParams] = useSearchParams();
  const kind = params.get('kind') || '';
  const cat = params.get('exam') || 'All';
  const { data, error, loading, reload } = useApi('/tests');
  useTitle(kind === 'pyq' ? 'PYQs' : 'Test Series');

  const exams = examCategories(site);
  const categories = ['All', ...exams];
  let list = data?.tests || [];
  if (kind) list = list.filter((t) => t.kind === kind);
  list = list.filter((t) => testInCategory(t, cat, exams));

  const setParam = (k, v) => {
    const p = new URLSearchParams(params);
    if (!v || v === 'All') p.delete(k);
    else p.set(k, v);
    setParams(p, { replace: true });
  };

  const chip = (active) => `chip ${active ? 'chip-on' : 'chip-off'}`;

  return (
    <div className="page">
      <div>
        <h1 className="text-base font-black tracking-tight text-slate-900 md:text-2xl">
          {kind === 'pyq' ? 'Previous Year Questions (PYQs)' : 'Nursing Officer Test Series'}
        </h1>
        <p className="text-xs text-slate-500 md:text-sm">
          {exams.filter((e) => !/other/i.test(e)).join(' • ')} and other nursing exams. Ranked all-India tests with detailed explanations
          after you submit.
        </p>
      </div>

      <div className="sticky top-[calc(env(safe-area-inset-top)+3.75rem)] z-20 -mx-4 space-y-2 bg-slate-100/95 px-4 py-2 backdrop-blur md:static md:mx-0 md:bg-transparent md:p-0 md:backdrop-blur-none">
        <div className="flex gap-1.5 text-xs font-bold md:max-w-md">
          {[
            ['', 'All Tests'],
            ['mock', 'Mock Tests'],
            ['pyq', 'PYQs'],
          ].map(([k, label]) => (
            <button
              key={k}
              onClick={() => setParam('kind', k)}
              aria-pressed={kind === k}
              className={`seg ${kind === k ? 'border-nurse-600 bg-nurse-600 text-white' : 'border-slate-200 bg-white text-slate-600'}`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="no-scrollbar flex items-center space-x-1.5 overflow-x-auto pb-1 text-xs font-bold">
          {categories.map((c) => (
            <button key={c} onClick={() => setParam('exam', c)} aria-pressed={cat === c} className={chip(cat === c)}>
              {c}
            </button>
          ))}
        </div>
      </div>

      {error && <ErrorBox message={error} onRetry={reload} />}
      <div className="grid gap-3 md:grid-cols-2 md:gap-4 lg:grid-cols-3">
        {loading && <CardSkeleton count={4} />}
        {!loading && !error && list.length === 0 && (
          <Empty title="No tests here yet" text="Please check back soon or pick another category." />
        )}
        {list.map((t) => (
          <TestCard key={t.id} test={t} rounded="rounded-3xl" />
        ))}
      </div>
    </div>
  );
}
