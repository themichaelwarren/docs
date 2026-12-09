import { useEffect, useRef, useState } from 'react';
import { GripIcon } from '../components/icons';
import { tip } from '../components/Shortcuts';

/**
 * Drag-to-reorder for an admin list, as in the player's Up next: drag a row's grip (or ↑/↓ on it).
 * A blue line shows where it lands; near the window's top or bottom edge the page scrolls.
 * onMove(from, to) gets array indexes. The list's rows must be its direct <li> children.
 */
export function useDragSort(count: number, onMove: (from: number, to: number) => void, disabled = false) {
  const list = useRef<HTMLOListElement>(null);
  const [drag, setDrag] = useState<{ from: number; k: number } | null>(null);
  const pointerY = useRef(0);
  const dragRef = useRef(drag);
  dragRef.current = drag;

  // k = how many of the other rows sit above the pointer = the index the row lands at
  const overK = (y: number, from: number) => {
    let k = 0;
    list.current?.querySelectorAll<HTMLElement>(':scope > li').forEach((r, j) => {
      if (j === from) return;
      const b = r.getBoundingClientRect();
      if (y > b.top + b.height / 2) k++;
    });
    return k;
  };

  useEffect(() => {
    if (!drag) return;
    let raf = 0;
    const step = () => {
      const y = pointerY.current;
      const edge = 70;
      const v = y < edge ? -Math.ceil((edge - y) / 5) : y > window.innerHeight - edge ? Math.ceil((y - (window.innerHeight - edge)) / 5) : 0;
      if (v) {
        window.scrollBy(0, v);
        const d = dragRef.current;
        if (d) {
          const k = overK(y, d.from);
          if (k !== d.k) setDrag({ ...d, k });
        }
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [!!drag]); // eslint-disable-line react-hooks/exhaustive-deps

  // The row that shows the drop line, and on which side
  let lineAt = -1;
  let lineAfter = false;
  if (drag && drag.k !== drag.from) {
    const others = Array.from({ length: count }, (_, j) => j).filter((j) => j !== drag.from);
    if (drag.k < others.length) lineAt = others[drag.k];
    else (lineAt = others[others.length - 1]), (lineAfter = true);
  }

  const listClass = drag ? 'is-dragging' : '';
  const rowClass = (i: number) => [drag?.from === i && 'is-drag', lineAt === i && (lineAfter ? 'drop-after' : 'drop-before')].filter(Boolean).join(' ');

  // Called as grip(i), not <Grip />: a component made here would be new on every render and drop the pointer mid-drag
  const grip = (i: number) => (
    <button
      type="button"
      className="q-grip"
      disabled={disabled}
      {...tip('Drag to reorder · ↑/↓ to move')}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        pointerY.current = e.clientY;
        setDrag({ from: i, k: i });
      }}
      onPointerMove={(e) => {
        const d = dragRef.current;
        if (!d) return;
        pointerY.current = e.clientY;
        const k = overK(e.clientY, d.from);
        if (k !== d.k) setDrag({ ...d, k });
      }}
      onPointerUp={() => {
        const d = dragRef.current;
        if (d && d.k !== d.from) onMove(d.from, d.k);
        setDrag(null);
      }}
      onPointerCancel={() => setDrag(null)}
      onKeyDown={(e) => {
        const to = e.key === 'ArrowUp' ? i - 1 : e.key === 'ArrowDown' ? i + 1 : -1;
        if (to < 0 || to >= count) return;
        e.preventDefault();
        onMove(i, to);
        requestAnimationFrame(() => list.current?.querySelectorAll<HTMLElement>(':scope > li .q-grip')[to]?.focus());
      }}
    >
      <GripIcon />
    </button>
  );

  return { list, listClass, rowClass, grip };
}
