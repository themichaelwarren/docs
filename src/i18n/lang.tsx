import { useLocation, useNavigate } from 'react-router-dom';
import type { Lang } from '../content/types';
import { STRINGS } from './strings';

/** Language from the URL prefix (/en/…, /ja/…). */
export function useLang(): Lang {
  return useLocation().pathname.startsWith('/ja') ? 'ja' : 'en';
}

export function useT() {
  return STRINGS[useLang()];
}

/** Build an in-app link for the current language: href('/mixes/x') → /en/mixes/x */
export function useHref() {
  const lang = useLang();
  return (path: string) => `/${lang}${path === '/' ? '' : path}`;
}

/** Same page, other language. */
export function useSwitchLang() {
  const lang = useLang();
  const loc = useLocation();
  const nav = useNavigate();
  const other: Lang = lang === 'en' ? 'ja' : 'en';
  return {
    other,
    go: () => {
      localStorage.setItem('tmw.lang', other);
      nav(loc.pathname.replace(/^\/(en|ja)/, `/${other}`) + loc.search, { replace: true });
    },
  };
}

/** Pick the JA field when viewing in JA and it exists; report whether we fell back. */
export function pick<T extends object>(item: T, field: string, lang: Lang): { text: string; fallback: boolean } {
  const rec = item as Record<string, unknown>;
  const en = String(rec[field] ?? '');
  if (lang === 'ja') {
    const ja = String(rec[`${field}_ja`] ?? '');
    if (ja) return { text: ja, fallback: false };
    return { text: en, fallback: !!en };
  }
  return { text: en, fallback: false };
}

export function preferredLang(): Lang {
  const saved = localStorage.getItem('tmw.lang');
  if (saved === 'en' || saved === 'ja') return saved;
  return navigator.language?.toLowerCase().startsWith('ja') ? 'ja' : 'en';
}
