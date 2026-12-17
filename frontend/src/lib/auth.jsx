import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { get, post, put, getToken, setToken } from './api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!getToken()) {
      setReady(true);
      return;
    }
    get('/auth/me')
      .then((d) => setUser(d.user))
      .catch(() => setToken(null))
      .finally(() => setReady(true));
  }, []);

  useEffect(() => {
    const onLogout = () => setUser(null);
    window.addEventListener('ns-logout', onLogout);
    return () => window.removeEventListener('ns-logout', onLogout);
  }, []);

  const login = useCallback(async (email, password) => {
    const d = await post('/auth/login', { email, password });
    setToken(d.token);
    setUser(d.user);
    return d.user;
  }, []);

  const register = useCallback(async (form) => {
    const d = await post('/auth/register', form);
    setToken(d.token);
    setUser(d.user);
    return d.user;
  }, []);

  const updateProfile = useCallback(async (form) => {
    const d = await put('/auth/me', form);
    setUser(d.user);
    return d.user;
  }, []);

  // Used after a payment so the new Premium status shows at once.
  const replaceUser = useCallback((u) => setUser(u), []);

  const logout = useCallback(() => {
    // Revoke the server-side session before clearing the local token.
    if (getToken()) post('/auth/logout', {}).catch(() => {});
    setToken(null);
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, ready, login, register, logout, updateProfile, replaceUser, isAdmin: user?.role === 'admin' }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
