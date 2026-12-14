import { useState } from 'react';
import { useApi } from '../../lib/hooks';
import { formatDate, minsSecs } from '../../lib/format';
import { Loader, ErrorBox } from '../../components/ui';
import { PageTitle, Pager } from '../../components/admin/ui';

export default function AttemptsPage() {
  const [page, setPage] = useState(1);
  const [testId, setTestId] = useState('');
  const tests = useApi('/admin/tests');
  const { data, error, loading, reload } = useApi(`/admin/attempts?page=${page}&limit=25${testId ? `&testId=${testId}` : ''}`);

  return (
    <>
      <PageTitle title="Results" sub="Every test attempt by every student." />
      <select
        className="input mb-3 w-full sm:w-auto"
        value={testId}
        onChange={(e) => {
          setTestId(e.target.value);
          setPage(1);
        }}
      >
        <option value="">All tests</option>
        {tests.data?.tests.map((t) => (
          <option key={t.id} value={t.id}>
            {t.title}
          </option>
        ))}
      </select>
      {error && <ErrorBox message={error} onRetry={reload} />}
      <div className="space-y-2 md:hidden">
        {data?.attempts.map((a) => (
          <a
            key={a.id}
            href={`/results/${a.id}`}
            target="_blank"
            rel="noreferrer"
            className="card flex items-center justify-between gap-3 p-3 active:bg-slate-50"
          >
            <div className="min-w-0">
              <div className="truncate font-bold text-slate-900">{a.name}</div>
              <div className="truncate text-xs text-slate-500">{a.testTitle}</div>
              <div className="text-[11px] text-slate-400">
                {formatDate(a.createdAt)} • {minsSecs(a.timeSpent)} • {a.accuracy}%
              </div>
            </div>
            <div className="shrink-0 text-right text-sm font-black text-nurse-800">
              {a.score.toFixed(2)}/{a.total}
            </div>
          </a>
        ))}
        {loading && <Loader />}
        {data && data.attempts.length === 0 && <div className="p-6 text-center text-sm text-slate-500">No results yet.</div>}
      </div>
      <div className="card hidden overflow-x-auto md:block">
        <table className="w-full min-w-[680px] text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
            <tr>
              <th className="px-4 py-2.5">Student</th>
              <th className="px-4 py-2.5">Test</th>
              <th className="px-4 py-2.5">Score</th>
              <th className="px-4 py-2.5">Accuracy</th>
              <th className="px-4 py-2.5">Time</th>
              <th className="px-4 py-2.5">Date</th>
              <th className="px-4 py-2.5" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {data?.attempts.map((a) => (
              <tr key={a.id}>
                <td className="px-4 py-2.5">
                  <div className="font-semibold text-slate-900">{a.name}</div>
                  <div className="text-[11px] text-slate-400">{a.email}</div>
                </td>
                <td className="max-w-[240px] truncate px-4 py-2.5 text-xs text-slate-600">{a.testTitle}</td>
                <td className="px-4 py-2.5 font-black text-nurse-800">
                  {a.score.toFixed(2)}/{a.total}
                </td>
                <td className="px-4 py-2.5 text-xs">{a.accuracy}%</td>
                <td className="px-4 py-2.5 text-xs">{minsSecs(a.timeSpent)}</td>
                <td className="px-4 py-2.5 text-xs text-slate-500">{formatDate(a.createdAt)}</td>
                <td className="px-4 py-2.5 text-right">
                  <a href={`/results/${a.id}`} target="_blank" rel="noreferrer" className="text-xs font-bold text-nurse-700">
                    Open
                  </a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {loading && <Loader />}
        {data && data.attempts.length === 0 && <div className="p-6 text-center text-sm text-slate-500">No results yet.</div>}
      </div>
      {data && <Pager page={page} total={data.total} limit={data.limit} onPage={setPage} />}
    </>
  );
}
