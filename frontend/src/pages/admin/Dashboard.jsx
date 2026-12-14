import { Link } from 'react-router-dom';
import { Users, FileCheck2, ClipboardList, Briefcase, BookOpen, Bell, Plus, Video } from 'lucide-react';
import { useApi } from '../../lib/hooks';
import { timeAgo } from '../../lib/format';
import { Loader, ErrorBox } from '../../components/ui';
import { PageTitle } from '../../components/admin/ui';

export default function Dashboard() {
  const { data, error, loading, reload } = useApi('/admin/stats');
  if (loading) return <Loader />;
  if (error) return <ErrorBox message={error} onRetry={reload} />;
  const d = data;
  const cards = [
    { label: 'Students', value: d.users, sub: `+${d.newUsersThisWeek} this week`, icon: Users, color: 'bg-nurse-600', to: '/admin/users' },
    {
      label: 'Test attempts',
      value: d.attempts,
      sub: `${d.attemptsThisWeek} this week`,
      icon: ClipboardList,
      color: 'bg-emerald-600',
      to: '/admin/attempts',
    },
    { label: 'Tests', value: d.tests, sub: `${d.questions} questions`, icon: FileCheck2, color: 'bg-violet-600', to: '/admin/tests' },
    {
      label: 'Job alerts',
      value: d.jobs,
      sub: `${d.notifications} notifications sent`,
      icon: Briefcase,
      color: 'bg-amber-500',
      to: '/admin/jobs',
    },
    { label: 'Notes & PDFs', value: d.notes, sub: `${d.classes || 0} classes`, icon: BookOpen, color: 'bg-pink-600', to: '/admin/notes' },
  ];
  return (
    <>
      <PageTitle title="Dashboard" sub="A quick look at your site." />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        {cards.map((c) => (
          <Link key={c.label} to={c.to} className="card p-4 transition hover:shadow-md">
            <div className={`mb-2 flex h-9 w-9 items-center justify-center rounded-xl text-white ${c.color}`}>
              <c.icon className="h-4 w-4" />
            </div>
            <div className="text-2xl font-black text-slate-900">{Number(c.value).toLocaleString('en-IN')}</div>
            <div className="text-xs font-bold text-slate-600">{c.label}</div>
            <div className="text-[11px] text-slate-400">{c.sub}</div>
          </Link>
        ))}
      </div>

      <div className="mt-5 flex flex-wrap gap-2">
        <Link to="/admin/classes" className="btn-primary">
          <Video className="h-4 w-4" /> Manage classes
        </Link>
        <Link to="/admin/jobs?new=1" className="btn-light">
          <Plus className="h-4 w-4" /> Add job alert
        </Link>
        <Link to="/admin/notifications" className="btn-light">
          <Bell className="h-4 w-4" /> Send notification
        </Link>
        <Link to="/admin/tests?new=1" className="btn-light">
          <FileCheck2 className="h-4 w-4" /> New test
        </Link>
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <div className="card p-4">
          <h3 className="mb-3 text-sm font-black text-slate-800">Latest results</h3>
          {d.recentAttempts.length === 0 && <p className="text-sm text-slate-500">No attempts yet.</p>}
          <div className="divide-y divide-slate-100">
            {d.recentAttempts.map((a) => (
              <div key={a.id} className="flex items-center justify-between py-2 text-sm">
                <div className="min-w-0">
                  <div className="truncate font-semibold text-slate-800">{a.name}</div>
                  <div className="truncate text-xs text-slate-500">{a.testTitle}</div>
                </div>
                <div className="shrink-0 text-right">
                  <div className="font-black text-nurse-800">
                    {a.score.toFixed(2)}/{a.total}
                  </div>
                  <div className="text-[11px] text-slate-400">{timeAgo(a.createdAt)}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="card p-4">
          <h3 className="mb-3 text-sm font-black text-slate-800">New students</h3>
          <div className="divide-y divide-slate-100">
            {d.recentUsers.map((u) => (
              <div key={u.id} className="flex items-center justify-between py-2 text-sm">
                <div className="min-w-0">
                  <div className="truncate font-semibold text-slate-800">
                    {u.name} {u.role === 'admin' && <span className="text-[10px] font-bold text-amber-700">ADMIN</span>}
                  </div>
                  <div className="truncate text-xs text-slate-500">{u.email}</div>
                </div>
                <div className="shrink-0 text-[11px] text-slate-400">{timeAgo(u.createdAt)}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
