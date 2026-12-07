import { useEffect } from 'react';
import { useLang } from '../i18n/lang';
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
  mini: { keys: ['M'], en: 'Minimize / expand the player', ja: 'プレーヤーを最小化／展開' },
  full: { keys: ['F'], en: 'Full-screen player on / off', ja: '全画面プレーヤーの切り替え' },
  close: { keys: ['Esc'], en: 'Close (search, full screen, this sheet)', ja: '閉じる（検索・全画面・この一覧）' },
} as const;
export type ShortcutId = keyof typeof SHORTCUTS;

const GROUPS: { en: string; ja: string; ids: ShortcutId[] }[] = [
  { en: 'Site', ja: 'サイト', ids: ['search', 'sidebar', 'help', 'close'] },
  { en: 'Player', ja: 'プレーヤー', ids: ['play', 'back', 'fwd', 'prev', 'next', 'mini', 'full'] },
];

/** Tooltip text: "Label (key)". */
export const hint = (label: string, id: ShortcutId) => `${label} (${SHORTCUTS[id].keys[0]})`;

export default function ShortcutsSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const lang = useLang();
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
      <div className="shortcuts" role="dialog" aria-label={SHORTCUTS.help[lang]} onMouseDown={(e) => e.stopPropagation()}>
        <header>
          <h2>{SHORTCUTS.help[lang]}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <CloseIcon />
          </button>
        </header>
        <div className="shortcuts-groups">
          {GROUPS.map((g) => (
            <section key={g.en}>
              <h3>{g[lang]}</h3>
              <dl>
                {g.ids.map((id) => (
                  <div key={id}>
                    <dt>
                      {SHORTCUTS[id].keys.map((k, i) => (
                        <span key={k}>
                          {i > 0 && <span className="dim"> / </span>}
                          <kbd>{k}</kbd>
                        </span>
                      ))}
                    </dt>
                    <dd>{SHORTCUTS[id][lang]}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
        <p className="dim small">{lang === 'ja' ? '入力欄にいる間は、⌘付きのもの以外は効きません。' : 'Single keys work whenever you’re not typing in a box.'}</p>
      </div>
    </div>
  );
}
