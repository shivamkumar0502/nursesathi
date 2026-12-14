import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { get } from './api';

// Site texts and home-page tiles. They come from the admin "Site settings".
const SiteContext = createContext({ site: null, reloadSite: () => {} });

export function SiteProvider({ children }) {
  const [site, setSite] = useState(null);
  const reloadSite = useCallback(() => {
    get('/settings')
      .then((d) => setSite(d.site))
      .catch(() => setSite((s) => s || {}));
  }, []);
  useEffect(() => {
    reloadSite();
  }, [reloadSite]);
  return <SiteContext.Provider value={{ site, reloadSite }}>{children}</SiteContext.Provider>;
}

export const useSite = () => useContext(SiteContext);
