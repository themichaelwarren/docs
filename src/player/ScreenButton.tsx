import { useEffect, useState } from 'react';
import { ScreenExitIcon, ScreenIcon } from '../components/icons';
import { useT } from '../i18n/lang';

/** The browser's own full screen, as video players use: no tabs or menu bar. Not offered where the
 *  browser can't do it for a page (iPhone Safari allows only videos). */
export default function ScreenButton({ className = 'icon-btn' }: { className?: string }) {
  const t = useT();
  const [on, setOn] = useState(() => !!document.fullscreenElement);
  useEffect(() => {
    const change = () => setOn(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', change);
    return () => document.removeEventListener('fullscreenchange', change);
  }, []);
  if (!document.fullscreenEnabled) return null;
  const label = on ? t.exitScreen : t.enterScreen;
  return (
    <button
      className={className}
      onClick={() => (on ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => undefined)}
      aria-label={label}
      aria-pressed={on}
      data-tip={label}
    >
      {on ? <ScreenExitIcon /> : <ScreenIcon />}
    </button>
  );
}
