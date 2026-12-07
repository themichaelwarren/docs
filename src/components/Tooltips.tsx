import { useEffect, useRef, useState } from 'react';

/**
 * One tooltip for the whole page: any element with data-tip (and optionally
 * data-key) gets a quick, styled label on hover or keyboard focus, placed
 * below it (above if there's no room) and kept inside the window.
 * Touch taps don't show it.
 */
export default function Tooltips() {
  const [tip, setTip] = useState<{ text: string; key?: string; x: number; y: number; above: boolean } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const timer = useRef<number>(0);
  const target = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const show = (el: HTMLElement, delay: number) => {
      clearTimeout(timer.current);
      target.current = el;
      timer.current = window.setTimeout(() => {
        if (!el.isConnected || target.current !== el) return;
        const r = el.getBoundingClientRect();
        const above = r.bottom + 44 > window.innerHeight;
        setTip({ text: el.dataset.tip!, key: el.dataset.key, x: r.left + r.width / 2, y: above ? r.top - 8 : r.bottom + 8, above });
      }, delay);
    };
    const hide = () => {
      clearTimeout(timer.current);
      target.current = null;
      setTip(null);
    };
    const over = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      const el = (e.target as HTMLElement)?.closest?.('[data-tip]') as HTMLElement | null;
      if (el === target.current) return;
      if (el) show(el, tip ? 60 : 280); // quick to move between neighbours once one is showing
      else hide();
    };
    const focus = (e: FocusEvent) => {
      const el = (e.target as HTMLElement)?.closest?.('[data-tip]') as HTMLElement | null;
      if (el && el.matches(':focus-visible')) show(el, 0);
    };
    document.addEventListener('pointerover', over);
    document.addEventListener('pointerdown', hide, true);
    document.addEventListener('focusin', focus);
    document.addEventListener('focusout', hide);
    window.addEventListener('scroll', hide, true);
    window.addEventListener('keydown', hide);
    return () => {
      document.removeEventListener('pointerover', over);
      document.removeEventListener('pointerdown', hide, true);
      document.removeEventListener('focusin', focus);
      document.removeEventListener('focusout', hide);
      window.removeEventListener('scroll', hide, true);
      window.removeEventListener('keydown', hide);
    };
  }, [tip]);

  // Keep it inside the window once its width is known
  useEffect(() => {
    const el = box.current;
    if (!el || !tip) return;
    const w = el.offsetWidth;
    const left = Math.max(8, Math.min(window.innerWidth - w - 8, tip.x - w / 2));
    el.style.left = `${left}px`;
    el.style.visibility = 'visible';
  }, [tip]);

  if (!tip) return null;
  return (
    <div ref={box} className={`ui-tip${tip.above ? ' is-above' : ''}`} role="tooltip" style={{ top: tip.y, left: tip.x, visibility: 'hidden' }}>
      {tip.text}
      {tip.key && <kbd>{tip.key}</kbd>}
    </div>
  );
}
