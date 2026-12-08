import { useEffect, useState } from 'react';

/** Light / dark / follow the system. Saved per browser (tmw.theme); index.html applies it before first paint. */
export type Theme = 'light' | 'dark' | 'system';

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(() => (localStorage.getItem('tmw.theme') as Theme) || 'system');
  const [shown, setShown] = useState<'light' | 'dark'>('light'); // what's on screen now (Auto resolved)
  useEffect(() => {
    const mq = matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const now = theme === 'system' ? (mq.matches ? 'dark' : 'light') : theme;
      document.documentElement.dataset.theme = now;
      // The installed app's title bar (and phone browsers' toolbars) match the chosen theme
      document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute('content', now === 'dark' ? '#27262b' : '#ffffff'));
      setShown(now);
    };
    apply();
    if (theme === 'system') localStorage.removeItem('tmw.theme');
    else localStorage.setItem('tmw.theme', theme);
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [theme]);
  return [theme, setTheme, shown] as const;
}

