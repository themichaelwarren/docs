import { useEffect, useState, type ReactNode } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { useArchive } from '../content/ArchiveContext';
import { allTags, groupByYear, pathOf, tagPath } from '../content/util';
import { useHref, useLang, useT } from '../i18n/lang';
import { titleOf } from './bits';
import { ChevronIcon } from './icons';

/**
 * The card catalogue: a collapsible tree. Shelves (Songs, Mixes…) open into
 * years, years into entries. Open state is remembered, and the branch you're
 * reading is always opened.
 */
const OPEN_KEY = 'tmw.tree';
const loadOpen = (): Record<string, boolean> => {
  try {
    return JSON.parse(localStorage.getItem(OPEN_KEY) || '{}');
  } catch {
    return {};
  }
};

export default function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const a = useArchive();
  const t = useT();
  const lang = useLang();
  const href = useHref();
  const loc = useLocation();
  const [open, setOpen] = useState<Record<string, boolean>>(loadOpen);

  // Auto-open the branch for the current page
  useEffect(() => {
    const path = loc.pathname.replace(/^\/(en|ja)/, '');
    const add: Record<string, boolean> = {};
    const [, shelf, slug] = path.split('/');
    if (shelf) add[shelf] = true;
    const list = shelf === 'songs' ? a.songs : shelf === 'mixes' ? a.mixes : shelf === 'news' ? a.news : null;
    const hit = list?.find((x) => x.slug === slug);
    if (hit) add[`${shelf}/${hit.date.slice(0, 4)}`] = true;
    if (shelf === 'years' || shelf === 'catalogue') add.index = true;
    if (shelf === 'tags') {
      add.tags = true;
      if (slug) add[`tags/${decodeURIComponent(slug)}`] = true;
    }
    setOpen((o) => ({ ...o, ...add }));
  }, [loc.pathname, a]);

  useEffect(() => localStorage.setItem(OPEN_KEY, JSON.stringify(open)), [open]);

  const tags = allTags(a);
  const tagged = (tag: string) => [...a.mixes, ...a.songs, ...a.news].filter((e) => e.tags.includes(tag)).sort((x, y) => y.date.localeCompare(x.date));

  const toggle = (k: string) => setOpen((o) => ({ ...o, [k]: !o[k] }));

  const Branch = ({ id, label, to, count, children }: { id: string; label: string; to: string; count?: number; children?: ReactNode }) => (
    <li className={`branch${open[id] ? ' is-open' : ''}`}>
      <div className="branch-row">
        {children ? (
          <button className="twisty" onClick={() => toggle(id)} aria-expanded={!!open[id]} aria-label={label}>
            <ChevronIcon />
          </button>
        ) : (
          <span className="twisty" />
        )}
        <NavLink
          to={href(to)}
          end
          onClick={onNavigate}
          className={({ isActive }) => {
            const q = to.includes('?') ? to.slice(to.indexOf('?')) : '';
            return isActive && q === loc.search ? 'active' : '';
          }}
        >
          {label}
        </NavLink>
        {count != null && <span className="count">{count}</span>}
      </div>
      {children && open[id] && <ul>{children}</ul>}
    </li>
  );

  const shelf = <T extends { date: string; slug: string; title: string; title_ja?: string; accession: string }>(key: string, items: T[]) =>
    groupByYear(items).map(([year, list]) => (
      <Branch key={year} id={`${key}/${year}`} label={year} to={`/${key}?year=${year}`} count={list.length}>
        {list.map((e) => (
          <li key={e.slug} className="leaf">
            <NavLink to={href(`/${key}/${e.slug}`)} onClick={onNavigate} title={e.accession}>
              {titleOf(e, lang)}
            </NavLink>
          </li>
        ))}
      </Branch>
    ));

  return (
    <nav className="tree" aria-label={t.archive}>
      <ul>
        <Branch id="now" label={t.now} to="/" />
        <Branch id="news" label={t.news} to="/news" count={a.news.length}>
          {shelf('news', a.news)}
        </Branch>
        <Branch id="songs" label={t.songs} to="/songs" count={a.songs.length}>
          {shelf('songs', a.songs)}
        </Branch>
        <Branch id="mixes" label={t.mixes} to="/mixes" count={a.mixes.length}>
          {shelf('mixes', a.mixes)}
        </Branch>
        <Branch id="bands" label={t.bands} to="/bands" count={a.bands.length}>
          {a.bands.map((b) => (
            <li key={b.slug} className="leaf">
              <NavLink to={href(`/bands/${b.slug}`)} onClick={onNavigate}>
                {titleOf(b, lang)}
              </NavLink>
            </li>
          ))}
        </Branch>
        <Branch id="reads" label={t.reads} to="/reads" count={a.reads.length} />
        <Branch id="tags" label={t.tags} to="/tags" count={tags.length}>
          {tags
            .filter(([, n]) => n > 1)
            .map(([tag, n]) => (
              <Branch key={tag} id={`tags/${tag}`} label={`#${tag}`} to={tagPath(tag)} count={n}>
                {tagged(tag).map((e) => (
                  <li key={e.accession} className="leaf">
                    <NavLink to={href(pathOf(e))} onClick={onNavigate} title={e.accession}>
                      {titleOf(e, lang)}
                    </NavLink>
                  </li>
                ))}
              </Branch>
            ))}
          <li className="leaf">
            <NavLink to={href('/tags')} end onClick={onNavigate} className="dim">
              {t.moreTags} →
            </NavLink>
          </li>
        </Branch>
        <Branch id="index" label={t.index} to="/catalogue">
          <Branch id="catalogue" label={t.catalogue} to="/catalogue" />
          <Branch id="years" label={t.years} to="/years" />
        </Branch>
        <Branch id="about" label={t.about} to="/about" />
        <Branch id="contact" label={t.contact} to="/contact" />
      </ul>
    </nav>
  );
}
