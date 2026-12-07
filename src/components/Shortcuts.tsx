import { useEffect } from 'react';
import { CloseIcon } from './icons';

/** ⌘ on Apple keyboards, Ctrl elsewhere. */
export const MOD = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl+';

/**
 * Every keyboard shortcut, in one place: the ? sheet lists these, and
 * buttons put the matching key in their tooltip with hint().
 */
export const SHORTCUTS = {
  search: { keys: [`${MOD}K`, '/'], en: 'Search', ja: '検索' },
  sidebar: { keys: [`${MOD}\\`, '['], en: 'Show / hide the sidebar', ja: 'サイドバーの表示／非表示' },
  help: { keys: ['?'], en: 'Keyboard shortcuts', ja: 'キーボードショートカット' },
  play: { keys: ['Space', 'K'], en: 'Play / pause', ja: '再生／一時停止' },
  back: { keys: ['←'], en: 'Back 15 seconds', ja: '15秒戻る' },
  fwd: { keys: ['→'], en: 'Forward 15 seconds', ja: '15秒進む' },
  prev: { keys: ['⇧←', 'P'], en: 'Previous track', ja: '前の曲' },
  next: { keys: ['⇧→', 'N'], en: 'Next track', ja: '次の曲' },
  volUp: { keys: ['⇧↑'], en: 'Volume up', ja: '音量を上げる' },
  volDown: { keys: ['⇧↓'], en: 'Volume down', ja: '音量を下げる' },
  mini: { keys: ['M'], en: 'Minimize / expand the player', ja: 'プレーヤーを最小化／展開' },
  full: { keys: ['F'], en: 'Full-screen player on / off', ja: '全画面プレーヤーの切り替え' },
  close: { keys: ['Esc'], en: 'Close (search, full screen, this sheet)', ja: '閉じる（検索・全画面・この一覧）' },
} as const;
export type ShortcutId = keyof typeof SHORTCUTS;

const GROUPS: { en: string; ja: string; ids: ShortcutId[] }[] = [
  { en: 'Site', ja: 'サイト', ids: ['search', 'sidebar', 'help', 'close'] },
  { en: 'Player', ja: 'プレーヤー', ids: ['play', 'back', 'fwd', 'prev', 'next', 'volUp', 'volDown', 'mini', 'full'] },
];

/** Tooltip text: "Label (key)". */
export const hint = (label: string, id: ShortcutId) => `${label} (${SHORTCUTS[id].keys[0]})`;

/**
 * Props for a button's tooltip: what it does, and its key if it has one.
 * Drawn by <Tooltips /> (quicker and clearer than the browser's title tooltip).
 */
export const tip = (label: string, id?: ShortcutId) => ({
  'aria-label': label,
  'data-tip': label,
  ...(id ? { 'aria-keyshortcuts': SHORTCUTS[id].keys[0], 'data-key': SHORTCUTS[id].keys[0] } : {}),
});

/** Tooltip + shortcut for a control that already shows its name as text (keeps that text as its accessible name). */
export const keyTip = (label: string, key?: string) => ({
  'data-tip': label,
  ...(key ? { 'aria-keyshortcuts': key, 'data-key': key } : {}),
});

export interface ShortcutGroup {
  title: string;
  items: { keys: readonly string[]; label: string }[];
}

/** The site's shortcuts, grouped for the ? sheet. */
export function siteGroups(lang: 'en' | 'ja'): ShortcutGroup[] {
  return GROUPS.map((g) => ({ title: g[lang], items: g.ids.map((id) => ({ keys: SHORTCUTS[id].keys, label: SHORTCUTS[id][lang] })) }));
}

/** The ? sheet: any set of grouped shortcuts (the site's, or the admin's). */
export default function ShortcutsSheet({
  open,
  onClose,
  title,
  groups,
  note,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  groups: ShortcutGroup[];
  note?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === '?') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="search-backdrop" onMouseDown={onClose}>
      <div className="shortcuts" role="dialog" aria-label={title} onMouseDown={(e) => e.stopPropagation()}>
        <header>
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <CloseIcon />
          </button>
        </header>
        <div className="shortcuts-groups">
          {groups.map((g) => (
            <section key={g.title}>
              <h3>{g.title}</h3>
              <dl>
                {g.items.map((it) => (
                  <div key={it.label}>
                    <dt>
                      {it.keys.map((k, i) => (
                        <span key={k}>
                          {i > 0 && <span className="dim"> / </span>}
                          <kbd>{k}</kbd>
                        </span>
                      ))}
                    </dt>
                    <dd>{it.label}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
        {note && <p className="dim small">{note}</p>}
      </div>
    </div>
  );
}
