import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useArchive } from '../content/ArchiveContext';
import { buildIndex, search } from '../content/search';
import { useHref, useLang, useT } from '../i18n/lang';
import { kindLabel } from './bits';

export default function SearchDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const a = useArchive();
  const lang = useLang();
  const t = useT();
  const href = useHref();
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const index = useMemo(() => buildIndex(a, lang), [a, lang]);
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
    if (/^https?:/.test(h.href)) window.open(h.href, '_blank', 'noopener');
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
            {hits.length === 0 && <li className="dim">{t.noResults}</li>}
            {hits.map((h, i) => (
              <li key={h.kind + h.href + i} className={i === sel ? 'is-sel' : ''} onMouseEnter={() => setSel(i)} onClick={() => go(i)}>
                <span className="hit-kind">{kindLabel(h.kind, t)}</span>
                <span className="hit-main">
                  <span className="hit-title">{h.title}</span>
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
