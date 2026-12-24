import { useEffect, useState } from 'react';
import { NavLink, Route, Routes, Link, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  FileCheck2,
  BookOpen,
  Briefcase,
  Bell,
  Settings,
  BarChart3,
  ExternalLink,
  Menu,
  LogOut,
  X,
  Video,
  IndianRupee,
} from 'lucide-react';
import { useAuth } from '../../lib/auth';
import { useTitle } from '../../lib/hooks';
import { ToastProvider } from '../../components/admin/ui';
import Dashboard from './Dashboard';
import UsersPage from './Users';
import TestsPage from './Tests';
import QuestionsPage from './Questions';
import NotesPage from './Notes';
import ClassesPage from './Classes';
import JobsPage from './Jobs';
import NotificationsPage from './Notifications';
import AttemptsPage from './Attempts';
import SettingsPage from './Settings';
import PaymentsPage from './Payments';

const nav = [
  { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/admin/classes', label: 'Video Classes', icon: Video },
  { to: '/admin/notes', label: 'Notes & PDFs', icon: BookOpen },
  { to: '/admin/tests', label: 'Tests & Questions', icon: FileCheck2 },
  { to: '/admin/jobs', label: 'Job Alerts', icon: Briefcase },
  { to: '/admin/notifications', label: 'Notifications', icon: Bell },
  { to: '/admin/users', label: 'Users', icon: Users },
  { to: '/admin/payments', label: 'Payments', icon: IndianRupee },
  { to: '/admin/attempts', label: 'Results', icon: BarChart3 },
  { to: '/admin/settings', label: 'Site Settings', icon: Settings },
];

// compact = icon-only rail used on tablets
function Sidebar({ compact = false, onNavigate, onClose }) {
  const { user, logout } = useAuth();
  const item = (isActive) =>
    `flex items-center rounded-xl text-sm font-semibold transition ${compact ? 'h-11 w-11 justify-center' : 'gap-2.5 px-3 py-2.5'} ${
      isActive ? 'bg-white text-nurse-900' : 'text-nurse-100 hover:bg-white/10'
    }`;
  return (
    <aside className={`pt-safe flex h-full flex-col bg-nurse-950 text-nurse-100 ${compact ? 'w-[72px] items-center' : 'w-64'}`}>
      <div className={`flex items-center gap-2 border-b border-white/10 py-4 ${compact ? 'justify-center px-2' : 'px-5'}`}>
        <img src="/nursesathi-logo-v2.webp" alt="" className="h-10 w-10 shrink-0 rounded-full border-2 border-amber-400 bg-white object-contain" />
        {!compact && (
          <div className="flex-1">
            <div className="text-sm font-black text-white">
              NURSE <span className="text-amber-400">SATHI</span>
            </div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-nurse-300">Admin panel</div>
          </div>
        )}
        {onClose && (
          <button onClick={onClose} className="rounded-lg p-2 text-nurse-200 hover:bg-white/10" aria-label="Close menu">
            <X className="h-5 w-5" />
          </button>
        )}
      </div>
      <nav aria-label="Admin" className={`flex-1 space-y-1 overflow-y-auto ${compact ? 'p-2' : 'p-3'}`}>
        {nav.map((n) => (
          <NavLink
            key={n.to}
            to={n.to}
            end={n.end}
            onClick={onNavigate}
            title={compact ? n.label : undefined}
            aria-label={n.label}
            className={({ isActive }) => item(isActive)}
          >
            <n.icon className="h-[18px] w-[18px] shrink-0" />
            {!compact && n.label}
          </NavLink>
        ))}
      </nav>
      <div className={`pb-safe space-y-1 border-t border-white/10 text-xs ${compact ? 'p-2' : 'p-3'}`}>
        <Link to="/" title="View student site" className={item(false)}>
          <ExternalLink className="h-4 w-4 shrink-0" /> {!compact && 'View student site'}
        </Link>
        <button onClick={logout} title="Log out" className={`${item(false)} w-full`}>
          <LogOut className="h-4 w-4 shrink-0" /> {!compact && 'Log out'}
        </button>
        {!compact && <div className="truncate px-3 pt-1 text-[10px] text-nurse-300">{user?.email}</div>}
      </div>
    </aside>
  );
}

export default function AdminApp() {
  useTitle('Admin');
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const current = [...nav].reverse().find((n) => (n.end ? pathname === n.to : pathname.startsWith(n.to)));

  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [open]);

  return (
    <ToastProvider>
      <div className="min-h-[100dvh] bg-slate-50">
        {/* Laptop: full sidebar. Tablet: icon rail. Phone: slide-in drawer. */}
        <div className="fixed inset-y-0 left-0 z-30 hidden lg:block">
          <Sidebar />
        </div>
        <div className="fixed inset-y-0 left-0 z-30 hidden md:block lg:hidden">
          <Sidebar compact />
        </div>
        {open && (
          <div className="fixed inset-0 z-40 md:hidden">
            <div className="animate-fade absolute inset-0 bg-black/50" onClick={() => setOpen(false)} />
            <div className="relative h-full w-64 shadow-2xl">
              <Sidebar onNavigate={() => setOpen(false)} onClose={() => setOpen(false)} />
            </div>
          </div>
        )}

        <div className="md:pl-[72px] lg:pl-64">
          <header className="pt-safe sticky top-0 z-20 border-b border-slate-200 bg-white/90 backdrop-blur md:hidden">
            <div className="flex items-center justify-between px-2 py-2">
              <button onClick={() => setOpen(true)} className="rounded-lg p-2.5 hover:bg-slate-100" aria-label="Open menu">
                <Menu className="h-5 w-5" />
              </button>
              <span className="text-sm font-black text-nurse-900">{current?.label || 'Admin panel'}</span>
              <Link to="/" className="rounded-lg px-3 py-2.5 text-xs font-bold text-nurse-700">
                Site
              </Link>
            </div>
          </header>
          <main className="mx-auto max-w-6xl p-4 pb-[calc(2rem+env(safe-area-inset-bottom))] sm:p-6">
            <Routes>
              <Route index element={<Dashboard />} />
              <Route path="users" element={<UsersPage />} />
              <Route path="tests" element={<TestsPage />} />
              <Route path="tests/:id" element={<QuestionsPage />} />
              <Route path="classes" element={<ClassesPage />} />
              <Route path="notes" element={<NotesPage />} />
              <Route path="jobs" element={<JobsPage />} />
              <Route path="notifications" element={<NotificationsPage />} />
              <Route path="attempts" element={<AttemptsPage />} />
              <Route path="payments" element={<PaymentsPage />} />
              <Route path="settings" element={<SettingsPage />} />
            </Routes>
          </main>
        </div>
      </div>
    </ToastProvider>
  );
}
