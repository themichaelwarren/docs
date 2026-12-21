import { createContext, memo, useCallback, useContext, useState, type ReactNode } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { useArchive } from '../content/ArchiveContext';
import { usePlays } from '../content/plays';
import { allTags, groupByYear, pathOf, tagName, tagPath } from '../content/util';
import { useHref, useLang, useT } from '../i18n/lang';
import { titleOf } from './bits';
import { ChevronIcon } from './icons';

/**
 * The card catalogue: a collapsible tree. Shelves (Songs, Mixes…) open into
 * years, years into entries. Everything starts closed on each visit, so the
 * whole catalogue fits on one screen.
 */
type Tree = {
  open: Record<string, boolean>;
  toggle: (k: string) => void;
  search: string;
  href: (p: string) => string;
  onNavigate?: () => void;
};
const TreeCtx = createContext<Tree>(null as unknown as Tree);

// Defined once at module level: a component made inside render is a new type
// every render, so React rebuilt the whole tree (several times a second while
// the player ticked) and a tap could land on a button that had just been replaced.
function Branch({ id, label, to, count, children }: { id: string; label: string; to: string; count?: number; children?: ReactNode }) {
  const { open, toggle, search, href, onNavigate } = useContext(TreeCtx);
  return (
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
            return isActive && q === search ? 'active' : '';
          }}
        >
          {label}
        </NavLink>
        {count != null && <span className="count">{count}</span>}
      </div>
      {children && open[id] && <ul>{children}</ul>}
    </li>
  );
}

try {
  localStorage.removeItem('tmw.tree'); // open state used to be remembered
} catch {
  /* private mode */
}

export default memo(function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const a = useArchive();
  const plays = usePlays();
  const t = useT();
  const lang = useLang();
  const href = useHref();
  const loc = useLocation();
  const [open, setOpen] = useState<Record<string, boolean>>({});

  const tags = allTags(a);
  const tagged = (tag: string) => [...a.mixes, ...a.songs, ...a.news].filter((e) => e.tags.includes(tag)).sort((x, y) => y.date.localeCompare(x.date));

  const toggle = useCallback((k: string) => setOpen((o) => ({ ...o, [k]: !o[k] })), []);
  const ctx: Tree = { open, toggle, search: loc.search, href, onNavigate };

  const shelf = <
    T extends {
      date: string;
      slug: string;
      title: string;
      title_ja?: string;
      accession: string;
    },
  >(
    key: string,
    items: T[],
  ) =>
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
    <TreeCtx.Provider value={ctx}>
      <nav className="tree" aria-label={t.archive}>
        <ul>
          <Branch id="start" label={t.startHere} to="/start" />
          <Branch id="about" label={t.about} to="/about" />
          <Branch id="news" label={t.news} to="/news" count={a.news.length}>
            {shelf('news', a.news)}
          </Branch>
          <Branch id="songs" label={t.songs} to="/songs" count={a.songs.length}>
            {shelf('songs', a.songs)}
          </Branch>
          {(a.albums?.length ?? 0) > 0 && (
            <Branch id="albums" label={t.albums} to="/albums" count={a.albums!.length}>
              {shelf('albums', a.albums!)}
            </Branch>
          )}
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
          {(a.projects?.length ?? 0) > 0 && (
            <Branch id="projects" label={t.projects} to="/projects" count={a.projects!.length}>
              {a.projects!.map((p) => (
                <li key={p.slug} className="leaf">
                  <NavLink to={href(`/projects/${p.slug}`)} onClick={onNavigate}>
                    {titleOf(p, lang)}
                  </NavLink>
                </li>
              ))}
            </Branch>
          )}
          {(a.shows?.length ?? 0) > 0 && <Branch id="shows" label={t.shows} to="/shows" count={a.shows!.length} />}
          {(a.went?.length ?? 0) > 0 && <Branch id="went" label={t.wentTo} to="/went-to" count={a.went!.length} />}
          <Branch id="reads" label={t.reads} to="/reads" count={a.reads.length} />
          <Branch id="life" label={t.lifeExperiments} to="/life-experiments" />
          {/* always listed: the page has the 2012 collage even before anyone is published */}
          <Branch id="heroes" label={t.heroWall} to="/heroes" count={a.heroes?.length || undefined} />
          {(plays?.counts.size ?? 0) > 0 && <Branch id="plays" label={t.mostPlayed} to="/plays" />}
          <Branch id="tags" label={t.tags} to="/tags" count={tags.length}>
            {tags
              .filter(([, n]) => n > 1)
              .map(([tag, n]) => (
                <Branch key={tag} id={`tags/${tag}`} label={`#${tagName(a, tag, lang)}`} to={tagPath(tag)} count={n}>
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
          <Branch id="index" label={t.index} to="/catalog">
            <Branch id="catalogue" label={t.catalogue} to="/catalog" />
            <Branch id="years" label={t.years} to="/years" />
          </Branch>
          <Branch id="contact" label={t.contact} to="/contact" />
          {(a.changelog?.length ?? 0) > 0 && <Branch id="changelog" label={t.changelog} to="/changelog" />}
        </ul>
      </nav>
    </TreeCtx.Provider>
  );
});
