import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useArchive } from '../content/ArchiveContext';
import { actionDocs, buildIndex, pageDocs, search } from '../content/search';
import { useHref, useLang, useT } from '../i18n/lang';
import { kindLabel } from './bits';

export interface SearchAction {
  id: string;
  title: string;
  sub?: string;
  keywords: string;
}

export default function SearchDialog({
  open,
  onClose,
  actions = [],
  onAction,
}: {
  open: boolean;
  onClose: () => void;
  actions?: SearchAction[];
  onAction?: (id: string) => void;
}) {
  const a = useArchive();
  const lang = useLang();
  const t = useT();
  const href = useHref();
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(0);
  // Hover picks a result only when the mouse really moves: results appearing under a still cursor
  // fire mouseenter/mousemove too (Chromium, Dia), which would pull the highlight off the top result
  const lastPointer = useRef<string | null>(null);
  const hover = (e: React.MouseEvent, i: number) => {
    const at = `${e.clientX},${e.clientY}`;
    const moved = lastPointer.current !== null && lastPointer.current !== at;
    lastPointer.current = at;
    if (moved && i !== sel) setSel(i);
  };
  const input = useRef<HTMLInputElement>(null);
  const index = useMemo(() => [...buildIndex(a, lang), ...pageDocs(lang), ...actionDocs(actions)], [a, lang, actions]);
  const hits = useMemo(() => search(index, q), [index, q]);

  useEffect(() => {
    if (open) {
      setSel(0);
      setTimeout(() => input.current?.select(), 0);
    }
  }, [open]);
  useEffect(() => setSel(0), [q]);

  if (!open) return null;

  const go = (i: number) => {
    const h = hits[i];
    if (!h) return;
    onClose();
    if (h.action) onAction?.(h.action);
    else if (/^https?:/.test(h.href)) window.open(h.href, '_blank', 'noopener');
    else nav(href(h.href));
  };

  return (
    <div className="search-backdrop" onMouseDown={onClose}>
      <div className="search" role="dialog" aria-label={t.search} onMouseDown={(e) => e.stopPropagation()}>
        <input
          ref={input}
          autoFocus
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={`${t.search} — ${t.searchHint}`}
          onKeyDown={(e) => {
            if (e.key === 'Escape') onClose();
            else if (e.key === 'ArrowDown') {
              e.preventDefault();
              setSel((s) => Math.min(s + 1, hits.length - 1));
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setSel((s) => Math.max(s - 1, 0));
            } else if (e.key === 'Enter') go(sel);
          }}
          aria-label={t.search}
        />
        {q && (
          <ol className="search-hits">
            {hits.length === 0 && <li className="dim no-hits">{t.noResults}</li>}
            {hits.map((h, i) => (
              <li key={h.kind + h.href + (h.action ?? '') + i} className={`${i === sel ? 'is-sel' : ''} hit-${h.kind}`} onMouseMove={(e) => hover(e, i)} onClick={() => go(i)}>
                <span className="hit-kind">{kindLabel(h.kind, t)}</span>
                <span className="hit-main">
                  <span className="hit-title">
                    {h.kind === 'tag' ? '#' : ''}
                    {h.title}
                  </span>
                  {h.sub && <span className="hit-sub">{h.sub}</span>}
                </span>
                <span className="acc dim">{h.accession}</span>
              </li>
            ))}
          </ol>
        )}
        <div className="search-foot dim small">↑↓ · ⏎ · esc</div>
      </div>
    </div>
  );
}
