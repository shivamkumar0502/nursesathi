import { useCallback, useEffect, useRef, useState } from 'react';
import { get } from './api';

// Loads data from the API and gives { data, error, loading, reload }.
export function useApi(path, deps = []) {
  const [state, setState] = useState({ data: null, error: null, loading: !!path });
  const ctrl = useRef(null);

  const load = useCallback(async () => {
    if (!path) return;
    ctrl.current?.abort();
    const c = new AbortController();
    ctrl.current = c;
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const data = await get(path, { signal: c.signal });
      setState({ data, error: null, loading: false });
    } catch (e) {
      if (e.name !== 'AbortError') setState({ data: null, error: e.message, loading: false });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, ...deps]);

  useEffect(() => {
    load();
    return () => ctrl.current?.abort();
  }, [load]);

  return { ...state, reload: load };
}

// Sets the browser tab title for the current page.
export function useTitle(title) {
  useEffect(() => {
    const prev = document.title;
    document.title = title ? `${title} • Nurse Sathi` : 'Nurse Sathi - Nursing Officer Exam Test Series';
    return () => {
      document.title = prev;
    };
  }, [title]);
}

// true when the phone has no internet connection.
export function useOnline() {
  const [online, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  return online;
}

// Media query hook, e.g. useMedia('(min-width: 768px)').
export function useMedia(query) {
  const get = () => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(query).matches : false);
  const [match, setMatch] = useState(get);
  useEffect(() => {
    const m = window.matchMedia(query);
    const on = () => setMatch(m.matches);
    on();
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, [query]);
  return match;
}
