import { useEffect, useState } from 'react';

import { getSiteSettingsApi } from './adminApi';

// Admin "Genel Ayarlar"da kaydedilen site içeriği. Sayfalar arasında bir kez çekilir.
let cache = null;
let pending = null;

const load = () => {
  if (cache) return Promise.resolve(cache);
  if (!pending) {
    pending = getSiteSettingsApi()
      .then((s) => { cache = s || {}; return cache; })
      .catch(() => { pending = null; return {}; });
  }
  return pending;
};

const useSiteSettings = () => {
  const [settings, setSettings] = useState(cache ?? {});
  useEffect(() => {
    let alive = true;
    load().then((s) => { if (alive) setSettings(s); });
    return () => { alive = false; };
  }, []);
  return settings;
};

export default useSiteSettings;
