import { useEffect, useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Trophy, Sparkles } from 'lucide-react';
import { useApi, useTitle } from '../../lib/hooks';
import { useAuth } from '../../lib/auth';
import { minsSecs } from '../../lib/format';
import { Loader, ErrorBox, Empty } from '../../components/ui';

const medal = ['🥇', '🥈', '🥉'];

export default function Ranks() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const tests = useApi('/tests');
  const list = useMemo(() => tests.data?.tests || [], [tests.data]);
  const testId = params.get('test') || (list[0] ? String(list[0].id) : '');
  const board = useApi(testId ? `/tests/${testId}/leaderboard?limit=50` : null, [user?.id]);

  useEffect(() => {
    if (!params.get('test') && list[0]) setParams({ test: String(list[0].id) }, { replace: true });
  }, [list, params, setParams]);

  const me = board.data?.me;
  useTitle('Leaderboard');

  return (
    <div className="page md:max-w-3xl lg:max-w-3xl">
      <div className="rounded-3xl bg-gradient-to-br from-amber-500 to-orange-600 p-5 text-center text-white shadow-lg">
        <Trophy className="mx-auto h-8 w-8" />
        <h1 className="mt-1 text-lg font-black tracking-tight md:text-2xl">All India Nursing Leaderboard</h1>
        <p className="mt-0.5 text-xs font-medium text-amber-100">
          {board.data
            ? `Rankings among ${board.data.totalParticipants.toLocaleString('en-IN')} students for this test`
            : 'Pick a test to see its rankings'}
        </p>
      </div>

      {tests.loading && <Loader />}
      <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1 text-[11px] font-bold">
        {list.map((t) => (
          <button
            key={t.id}
            onClick={() => setParams({ test: String(t.id) }, { replace: true })}
            aria-pressed={String(t.id) === testId}
            className={`chip max-w-[240px] truncate ${String(t.id) === testId ? 'chip-on' : 'chip-off'}`}
          >
            {t.title}
          </button>
        ))}
      </div>

      {user ? (
        me ? (
          <div className="rounded-3xl border-2 border-amber-400 bg-nurse-900 p-4 text-white shadow-xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <div className="flex h-12 min-w-[3rem] items-center justify-center rounded-2xl bg-amber-400 px-2 text-lg font-black text-nurse-950 shadow">
                  #{me.rank}
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300">Your best standing</div>
                  <h3 className="text-sm font-bold text-white">{user.name}</h3>
                  <p className="text-[11px] text-nurse-200">
                    Score: {me.score.toFixed(2)} • {me.accuracy}% accuracy
                  </p>
                </div>
              </div>
              <div className="text-right">
                <div className="text-xs font-bold text-amber-300">{me.percentile} percentile</div>
                <span className="block text-[10px] text-nurse-300">Out of {me.totalParticipants}</span>
              </div>
            </div>
          </div>
        ) : (
          board.data && (
            <div className="rounded-2xl border border-slate-200 bg-white p-3 text-center text-xs text-slate-600">
              You have not taken this test yet.{' '}
              <Link to={`/tests/${testId}/start`} className="font-bold text-nurse-700 underline">
                Take it now
              </Link>{' '}
              to get your rank.
            </div>
          )
        )
      ) : (
        <div className="rounded-2xl border border-slate-200 bg-white p-3 text-center text-xs text-slate-600">
          <Link to="/login" className="font-bold text-nurse-700 underline">
            Log in
          </Link>{' '}
          to see your own rank.
        </div>
      )}

      <div className="space-y-3 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-center justify-between px-1">
          <h3 className="flex items-center space-x-1.5 text-xs font-black uppercase tracking-wider text-slate-800">
            <Sparkles className="h-4 w-4 text-amber-500" />
            <span>Top Students</span>
          </h3>
          <span className="text-[10px] font-medium text-slate-500">Best attempt of each student</span>
        </div>
        {board.loading && <Loader />}
        {board.error && <ErrorBox message={board.error} onRetry={board.reload} />}
        {board.data && board.data.top.length === 0 && (
          <Empty title="No one has taken this test yet" text="Be the first to set the top score!" />
        )}
        <div className="space-y-2">
          {board.data?.top.map((r) => (
            <div
              key={r.userId}
              className={`flex items-center justify-between rounded-2xl border p-2.5 ${r.userId === user?.id ? 'border-amber-300 bg-amber-50' : 'border-slate-100 bg-slate-50/60'}`}
            >
              <div className="flex min-w-0 items-center space-x-2.5">
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-black ${r.rank <= 3 ? 'bg-amber-100' : 'bg-slate-100 text-slate-700'}`}
                >
                  {medal[r.rank - 1] || `#${r.rank}`}
                </span>
                <div className="min-w-0">
                  <div className="truncate text-xs font-bold text-slate-900">
                    {r.name}
                    {r.userId === user?.id && <span className="ml-1 text-amber-700">(You)</span>}
                  </div>
                  <div className="text-[10px] text-slate-500">
                    {r.state || '—'} • {minsSecs(r.timeSpent)}
                  </div>
                </div>
              </div>
              <div className="text-right">
                <div className="text-sm font-black text-nurse-800">{r.score.toFixed(2)}</div>
                <div className="text-[10px] font-semibold text-emerald-600">{r.accuracy}%</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
