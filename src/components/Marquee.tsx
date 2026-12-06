import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';

/**
 * One line of text. If it doesn't fit, it slides back and forth (pausing at
 * each end), like a car stereo; with reduced motion it truncates instead.
 */
export default function Marquee({ children, className = '' }: { children: ReactNode; className?: string }) {
  const outer = useRef<HTMLSpanElement>(null);
  const inner = useRef<HTMLSpanElement>(null);
  const [shift, setShift] = useState(0);

  useLayoutEffect(() => {
    const o = outer.current;
    const i = inner.current;
    if (!o || !i) return;
    const measure = () => setShift(Math.max(0, Math.ceil(i.scrollWidth - o.clientWidth)));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(o);
    ro.observe(i);
    return () => ro.disconnect();
  }, [children]);

  const style = { '--shift': `-${shift}px`, '--dur': `${(4 + shift / 30).toFixed(1)}s` } as CSSProperties;
  return (
    <span ref={outer} className={`marquee${shift > 0 ? ' is-moving' : ''} ${className}`} style={style}>
      <span ref={inner} className="marquee-inner">
        {children}
      </span>
    </span>
  );
}
