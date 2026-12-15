import { useEffect, useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Crumbs, Md, titleOf } from '../components/bits';
import { PlayIcon } from '../components/icons';
import { useArchive } from '../content/ArchiveContext';
import { artistKey, artistName, artistPath } from '../content/artists';
import type { Mix, Track } from '../content/types';
import { pathOf } from '../content/util';
import { useHref, useLang, useT } from '../i18n/lang';
import { usePlayer, type PlayerItem } from '../player/PlayerContext';
import { trackItems } from '../player/toItem';

/** The two that gather up everything: counting them, nearly every favourite "repeats" */
const ROUNDUPS = ['500', '1000'];

/** The same song across spellings: "(Remastered)", "- Single Version", accents and capitals don't matter */
const titleKey = (s: string) =>
  s
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[([][^)\]]*(remaster|version|mix|edit|feat|mono|stereo|live)[^)\]]*[)\]]|\s+-\s+.*(remaster|version|edit).*$/g, '')
    .replace(/&/g, 'and')
    .replace(/[^\p{L}\p{N}]/gu, '');

interface Song {
  key: string;
  tr: Track;
  on: { m: Mix; tr: Track }[]; // one per mix, oldest first
}

/** Songs I put on more than one mix, despite trying not to */
export default function Repeats() {
  const a = useArchive();
  const t = useT();
  const lang = useLang();
  const href = useHref();
  const player = usePlayer();
  const [params, setParams] = useSearchParams();
  const all = params.get('all') === '1';
  useEffect(() => {
    document.title = `${t.repeats} — ${t.siteTitle}`;
  }, [t.repeats, t.siteTitle]);

  const songs = useMemo(() => {
    const found = new Map<string, Song>();
    const mixes = a.mixes.filter((m) => all || !ROUNDUPS.includes(m.title)).sort((x, y) => (!x.date !== !y.date ? (x.date ? -1 : 1) : x.date.localeCompare(y.date)));
    for (const m of mixes)
      for (const tr of m.tracks) {
        if (!tr.artist || !tr.title) continue;
        const key = `${artistKey(tr.artist)}|${titleKey(tr.title)}`;
        const song = found.get(key) ?? { key, tr, on: [] };
        if (!song.on.some((x) => x.m === m)) song.on.push({ m, tr });
        found.set(key, song);
      }
    return [...found.values()].filter((s) => s.on.length > 1).sort((x, y) => y.on.length - x.on.length || x.tr.artist.localeCompare(y.tr.artist) || x.tr.title.localeCompare(y.tr.title));
  }, [a, all]);

  const groups = useMemo(() => {
    const by = new Map<number, Song[]>();
    for (const s of songs) by.set(s.on.length, [...(by.get(s.on.length) ?? []), s]);
    return [...by];
  }, [songs]);

  // Each song once, from the first mix that has it with audio
  const items = useMemo(() => {
    const byMix = new Map<Mix, PlayerItem[]>();
    const of = (m: Mix) => byMix.get(m) ?? byMix.set(m, trackItems(m, lang)).get(m)!;
    const out = new Map<string, PlayerItem>();
    for (const s of songs)
      for (const x of s.on) {
        const it = of(x.m).find((i) => i.id === `${x.m.accession}#${x.tr.n}`);
        if (it) {
          out.set(s.key, it);
          break;
        }
      }
    return out;
  }, [songs, lang]);

  return (
    <article className="repeats">
      <Crumbs trail={[{ label: t.mixes, to: '/mixes' }, { label: t.repeats }]} />
      <header className="page-head">
        <h1>{t.repeats}</h1>
        <p className="repeats-why">{t.repeatsWhy}</p>
        <div className="dim repeats-blurb">
          <Md md={((lang === 'ja' ? a.site.repeats_blurb_ja : a.site.repeats_blurb) ?? '').trim() || t.repeatsBlurb} />
        </div>
        <div className="actions">
          <button className="play-btn" disabled={!items.size} onClick={() => player.playList([...items.values()])}>
            ▶ {t.playAll}
          </button>
          <span className="dim small">{t.repeatsCount.replace('{n}', String(songs.length))}</span>
          <label className="small repeats-all">
            <input type="checkbox" checked={all} onChange={(e) => setParams(e.target.checked ? { all: '1' } : {}, { replace: true })} /> {t.repeatsAll}
          </label>
        </div>
      </header>
      {groups.map(([n, list]) => (
        <section key={n}>
          <h2>
            {t.onMixes.replace('{n}', String(n))} <span className="dim small">· {list.length}</span>
          </h2>
          <ul className="repeat-list">
            {list.map((s) => {
              const it = items.get(s.key);
              return (
                <li key={s.key}>
                  {it ? (
                    <button className="at-play" onClick={() => player.playList([it])} aria-label={`${t.play} ${s.tr.title}`}>
                      <PlayIcon />
                    </button>
                  ) : (
                    <span className="at-play" />
                  )}
                  <div>
                    <span className="at-title">{s.tr.title}</span>
                    <span className="dim">
                      {' · '}
                      <Link className="artist-link" to={href(artistPath(s.tr.artist))}>
                        {artistName(a, s.tr.artist, lang)}
                      </Link>
                    </span>
                    <span className="small repeat-on">
                      {s.on.map(({ m, tr }, i) => (
                        <span key={m.accession}>
                          {i > 0 && ', '}
                          <Link to={href(`${pathOf(m)}#t${tr.n}`)}>{titleOf(m, lang)}</Link>
                          {m.date && <span className="dim"> {m.date.slice(0, 4)}</span>}
                        </span>
                      ))}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </article>
  );
}
