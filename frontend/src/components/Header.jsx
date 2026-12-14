import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { Award, Bell, LogIn, Briefcase, Megaphone, ClipboardList, ExternalLink, X, Shield, Video, Trophy } from 'lucide-react';
import { useSite } from '../lib/site';
import { useAuth } from '../lib/auth';
import { useNotifications } from '../lib/notifications';
import { timeAgo } from '../lib/format';
import { NAV_ITEMS } from './BottomNav';

const typeIcon = { job: Briefcase, general: Megaphone, test: ClipboardList, class: Video };
const DESKTOP_NAV = [...NAV_ITEMS, { to: '/ranks', label: 'Ranks', icon: Trophy }];

function NotificationPanel({ onClose }) {
  const { list } = useNotifications();
  const navigate = useNavigate();

  const open = (n) => {
    if (!n.link) return;
    onClose();
    if (n.link.startsWith('/')) navigate(n.link);
    else window.open(n.link, '_blank', 'noopener,noreferrer');
  };

  return (
    <div
      role="dialog"
      aria-label="Notifications"
      className="animate-fade fixed inset-x-2 top-[calc(env(safe-area-inset-top)+3.75rem)] z-50 overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-800 shadow-2xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-11 sm:w-[380px]"
    >
      <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5">
        <span className="text-sm font-black">Notifications</span>
        <button onClick={onClose} className="rounded-full p-1 text-slate-400 hover:bg-slate-100" aria-label="Close">
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="max-h-[min(60vh,520px)] overflow-y-auto overscroll-contain">
        {list.length === 0 && <div className="p-6 text-center text-xs text-slate-500">No notifications yet.</div>}
        {list.map((n) => {
          const I = typeIcon[n.type] || Megaphone;
          return (
            <button
              key={n.id}
              onClick={() => open(n)}
              className="flex w-full gap-3 border-b border-slate-50 px-4 py-3 text-left hover:bg-slate-50 active:bg-slate-100"
            >
              <div
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${n.type === 'job' ? 'bg-amber-100 text-amber-700' : 'bg-nurse-100 text-nurse-700'}`}
              >
                <I className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold leading-snug text-slate-900">{n.title}</div>
                {n.message && <div className="mt-0.5 text-[11px] leading-snug text-slate-500">{n.message}</div>}
                <div className="mt-1 flex items-center gap-2 text-[10px] text-slate-400">
                  <span>{timeAgo(n.createdAt)}</span>
                  {n.link && (
                    <span className="inline-flex items-center gap-0.5 font-bold text-nurse-600">
                      {n.linkLabel || 'Open'} {!n.link.startsWith('/') && <ExternalLink className="h-3 w-3" />}
                    </span>
                  )}
                </div>
              </div>
            </button>
          );
        })}
      </div>
      <Link
        to="/jobs"
        onClick={onClose}
        className="block bg-slate-50 py-2.5 text-center text-xs font-bold text-nurse-700 hover:bg-slate-100"
      >
        See all job alerts →
      </Link>
    </div>
  );
}

export default function Header() {
  const { site } = useSite();
  const { user, isAdmin } = useAuth();
  const { unread, markSeen } = useNotifications();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const toggle = () => {
    if (!open) markSeen();
    setOpen((o) => !o);
  };

  return (
    <header className="pt-safe sticky top-0 z-40 border-b border-nurse-700/50 bg-gradient-to-r from-nurse-900 via-nurse-800 to-nurse-900 text-white shadow-md">
      {site?.announcement && (
        <div className="bg-amber-400 px-3 py-1 text-center text-[11px] font-bold text-nurse-950">
          {site.announcementLink ? (
            <a
              href={site.announcementLink}
              className="underline"
              target={site.announcementLink.startsWith('/') ? undefined : '_blank'}
              rel="noreferrer"
            >
              {site.announcement}
            </a>
          ) : (
            site.announcement
          )}
        </div>
      )}
      <div className="shell flex items-center justify-between gap-3 py-2.5">
        <Link to="/" className="flex min-w-0 items-center space-x-2.5 transition-transform active:scale-95">
          <div className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-amber-400 bg-white p-1 shadow-md">
            <div className="relative flex items-center justify-center">
              <span className="text-xl">🩺</span>
              <span className="absolute -right-1 -top-1 rounded-full bg-red-600 px-1 text-[9px] font-black text-white">RN</span>
            </div>
          </div>
          <div>
            <div className="flex items-center space-x-1.5">
              <h1 className="text-lg font-black leading-tight tracking-tight text-white">
                {site?.brandName ?? 'NURSE'} <span className="text-amber-400">{site?.brandHighlight ?? 'SATHI'}</span>
              </h1>
              {site?.showLiveBadge !== false && (
                <span className="animate-pulse rounded-full bg-red-500 px-1.5 text-[10px] font-bold uppercase tracking-wider">Live</span>
              )}
            </div>
            <p className="max-w-[200px] truncate text-[10px] font-medium tracking-wide text-nurse-200 min-[400px]:max-w-none">
              {site?.headerTagline ?? ''}
            </p>
          </div>
        </Link>

        <nav aria-label="Main" className="hidden flex-1 items-center justify-center gap-1 md:flex">
          {DESKTOP_NAV.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.end}
              className={({ isActive }) =>
                `rounded-full px-3 py-1.5 text-xs font-bold transition lg:px-4 lg:text-[13px] ${isActive ? 'bg-white text-nurse-900' : 'text-nurse-100 hover:bg-white/10'}`
              }
            >
              {n.label}
            </NavLink>
          ))}
        </nav>

        <div className="flex shrink-0 items-center space-x-1.5">
          <Link
            to="/ranks"
            title="Rank Hub"
            className="flex h-9 items-center space-x-1 whitespace-nowrap rounded-full border border-nurse-600/60 bg-nurse-800/80 px-2 text-xs font-semibold text-amber-300 active:bg-nurse-700 min-[460px]:px-2.5 md:hidden"
          >
            <Award className="h-3.5 w-3.5 text-amber-400" />
            <span className="hidden text-[11px] min-[460px]:inline">Rank Hub</span>
          </Link>

          <div className="relative" ref={ref}>
            <button
              onClick={toggle}
              className="relative flex h-9 w-9 items-center justify-center rounded-full border border-nurse-500/50 bg-nurse-700 active:scale-95"
              aria-label="Notifications"
            >
              <Bell className="h-4 w-4 text-nurse-100" />
              {unread > 0 && (
                <span className="absolute -right-1 -top-1 min-w-[16px] rounded-full bg-red-500 px-1 text-center text-[9px] font-black leading-4">
                  {unread > 9 ? '9+' : unread}
                </span>
              )}
            </button>
            {open && <NotificationPanel onClose={() => setOpen(false)} />}
          </div>

          {isAdmin && (
            <Link
              to="/admin"
              title="Admin panel"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-amber-400/60 bg-nurse-700"
            >
              <Shield className="h-4 w-4 text-amber-300" />
            </Link>
          )}

          <Link
            to={user ? '/profile' : '/login'}
            title={user ? 'My profile' : 'Log in'}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-nurse-500/50 bg-nurse-700 text-xs font-bold text-white active:scale-95"
          >
            {user ? <span>{user.name.trim().charAt(0).toUpperCase()}</span> : <LogIn className="h-4 w-4 text-nurse-200" />}
          </Link>
        </div>
      </div>
    </header>
  );
}
