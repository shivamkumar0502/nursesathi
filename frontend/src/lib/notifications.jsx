import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { get, post } from './api';
import { useAuth } from './auth';

// Keeps the notification list and unread count. Refreshes every 2 minutes
// and when the user comes back to the tab.
const NotifContext = createContext(null);
const GUEST_KEY = 'ns_notif_seen';

export function NotificationProvider({ children }) {
  const { user } = useAuth();
  const [list, setList] = useState([]);
  const [serverUnread, setServerUnread] = useState(0);
  const [guestSeen, setGuestSeen] = useState(() => {
    try {
      return Number(localStorage.getItem(GUEST_KEY) || 0);
    } catch {
      return 0;
    }
  });

  const refresh = useCallback(async () => {
    try {
      const d = await get('/notifications');
      setList(d.notifications);
      setServerUnread(d.unread);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    refresh();
    const t = setInterval(refresh, 120000);
    const onFocus = () => document.visibilityState === 'visible' && refresh();
    document.addEventListener('visibilitychange', onFocus);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, [refresh, user?.id]);

  const unread = useMemo(() => {
    if (user) return serverUnread;
    return list.filter((n) => toMs(n.createdAt) > guestSeen).length;
  }, [user, serverUnread, list, guestSeen]);

  const markSeen = useCallback(async () => {
    if (user) {
      if (serverUnread > 0) {
        setServerUnread(0);
        post('/notifications/seen').catch(() => {});
      }
    } else {
      const now = Date.now();
      setGuestSeen(now);
      try {
        localStorage.setItem(GUEST_KEY, String(now));
      } catch {
        /* ignore */
      }
    }
  }, [user, serverUnread]);

  return <NotifContext.Provider value={{ list, unread, refresh, markSeen }}>{children}</NotifContext.Provider>;
}

function toMs(d) {
  const s = String(d || '');
  const x = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(s) ? new Date(s.replace(' ', 'T') + 'Z') : new Date(s);
  return x.getTime() || 0;
}

export const useNotifications = () => useContext(NotifContext);
