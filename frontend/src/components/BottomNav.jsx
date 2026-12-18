import { NavLink } from 'react-router-dom';
import { Home, FileText, BookOpen, Briefcase, Video, Info } from 'lucide-react';

export const NAV_ITEMS = [
  { to: '/', label: 'Home', icon: Home, end: true },
  { to: '/about', label: 'About', icon: Info },
  { to: '/classes', label: 'Classes', icon: Video, badge: 'Live' },
  { to: '/tests', label: 'Test Series', icon: FileText },
  { to: '/notes', label: 'Notes', icon: BookOpen },
  { to: '/jobs', label: 'Jobs', icon: Briefcase },
];

// Tab bar for phones. On tablets the same links sit in the header instead.
export default function BottomNav() {
  return (
    <nav
      aria-label="Main"
      className="pb-safe fixed bottom-0 left-0 right-0 z-40 border-t border-slate-200 bg-white/95 shadow-[0_-4px_16px_rgba(15,23,42,0.06)] backdrop-blur-md lg:hidden"
    >
      <div className="mx-auto grid h-16 max-w-md grid-cols-6 items-center px-1">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `relative flex h-full w-full flex-col items-center justify-center transition-colors active:bg-slate-50 ${
                  isActive ? 'font-bold text-nurse-700' : 'text-slate-500'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <div className="relative">
                    <Icon className={`h-5 w-5 transition-transform ${isActive ? 'scale-110 text-nurse-600' : ''}`} />
                    {item.badge && (
                      <span className="absolute -right-3 -top-1 rounded-full bg-red-500 px-1 text-[8px] font-extrabold uppercase text-white">
                        {item.badge}
                      </span>
                    )}
                  </div>
                  <span className={`mt-1 text-[11px] tracking-tight ${isActive ? 'font-bold text-nurse-800' : 'font-medium'}`}>
                    {item.label}
                  </span>
                  {isActive && <div className="absolute top-0 h-0.5 w-8 rounded-full bg-nurse-600" />}
                </>
              )}
            </NavLink>
          );
        })}
      </div>
    </nav>
  );
}
