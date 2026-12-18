import { useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import Art from '../components/Art';
import { ArtLightbox } from '../components/Lightbox';
import { useArchive } from '../content/ArchiveContext';
import type { Project } from '../content/types';
import { allEntries, day, pathOf, shownTags } from '../content/util';
import { Crumbs, FallbackNote, kindLabel, Md, Tags, titleOf, ImageSource } from '../components/bits';
import { pick, useHref, useLang, useT } from '../i18n/lang';
import NotFound from './NotFound';

const role = (p: Project, ja: boolean) => (ja && p.role_ja) || p.role;

/** Projects: bigger things than one record (a festival, a website…), each told as a case study. */
export default function Projects() {
  const a = useArchive();
  const t = useT();
  const lang = useLang();
  const href = useHref();
  const list = a.projects ?? [];
  useEffect(() => {
    document.title = `${t.projects} — ${t.siteTitle}`;
  }, [t.projects, t.siteTitle]);
  return (
    <article className="projects">
      <Crumbs trail={[{ label: t.projects }]} />
      <header className="page-head">
        <h1>{t.projects}</h1>
        <p className="dim">{t.projectsBlurb}</p>
      </header>
      <ul className="project-grid">
        {list.map((p) => {
          const sum = pick(p, 'summary', lang);
          return (
            <li key={p.slug}>
              <Link to={href(`/projects/${p.slug}`)} className="project-card">
                <span className="project-cover">{p.image ? <Art src={p.image} alt="" loading="lazy" /> : <span className="noart" />}</span>
                <span className="project-title">{titleOf(p, lang)}</span>
                <span className="project-meta dim small">{[p.years, role(p, lang === 'ja')].filter(Boolean).join(' · ')}</span>
                {sum.text && <span className="project-sum small">{sum.text}</span>}
              </Link>
            </li>
          );
        })}
      </ul>
    </article>
  );
}

/** One project: cover, what it was and my part, the write-up with its pictures, more photos, and what's related on the site. */
export function ProjectDetail() {
  const { slug = '' } = useParams();
  const a = useArchive();
  const t = useT();
  const lang = useLang();
  const href = useHref();
  const list = a.projects ?? [];
  const p = list.find((x) => x.slug === slug);
  useEffect(() => {
    document.title = p ? `${titleOf(p, lang)} — ${t.siteTitle}` : t.siteTitle;
  }, [p, lang, t.siteTitle]);
  if (!p) return <NotFound />;
  const sum = pick(p, 'summary', lang);
  const body = pick(p, 'body', lang);
  const band = p.band ? a.bands.find((b) => b.slug === p.band) : undefined;
  // Related: anything on the site that shares one of the project's tags, newest first
  const tags = shownTags(p.tags);
  const related = tags.length ? allEntries(a).filter((e) => 'tags' in e && e.tags.some((x) => tags.includes(x))) : [];
  related.sort((x, y) => ('date' in y ? y.date : '').localeCompare('date' in x ? x.date : ''));
  const i = list.indexOf(p);
  const prev = list[i - 1];
  const next = list[i + 1];

  return (
    <article className="project">
      <Crumbs trail={[{ label: t.projects, to: '/projects' }, { label: titleOf(p, lang) }]} />
      <header className="project-head">
        {p.image && <ArtLightbox className="project-hero" src={p.image} alt={titleOf(p, lang)} />}
        {p.image && <ImageSource label={p.image_source} url={p.image_source_url} />}
        <h1>{titleOf(p, lang)}</h1>
        {lang === 'en' && p.title_ja && <div className="dim" lang="ja">{p.title_ja}</div>}
        <p className="project-facts">
          {[p.years, role(p, lang === 'ja') && `${t.role}: ${role(p, lang === 'ja')}`].filter(Boolean).join(' · ')}
          {band && (
            <>
              {' · '}
              <Link to={href(pathOf(band))}>{titleOf(band, lang)}</Link>
            </>
          )}
          {p.link && (
            <>
              {' · '}
              <a href={p.link} target="_blank" rel="noopener">
                {p.link.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')} ↗
              </a>
            </>
          )}
        </p>
        {sum.text && (
          <p className="project-summary">
            {sum.text} <FallbackNote show={sum.fallback} />
          </p>
        )}
      </header>

      {body.text && (
        <section className="project-body">
          <FallbackNote show={body.fallback} />
          <Md md={body.text} />
        </section>
      )}

      {p.gallery.length > 0 && (
        <section>
          <h2>{t.photos}</h2>
          <ul className="project-gallery">
            {p.gallery.map((src) => (
              <li key={src}>
                <ArtLightbox src={src} alt="" />
                <ImageSource label={p.gallery_credits?.[src]?.label} url={p.gallery_credits?.[src]?.url} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {related.length > 0 && (
        <section>
          <h2>
            {t.related} <span className="dim small">{related.length}</span>
          </h2>
          <ul className="index-list">
            {related.map((e) => (
              <li key={e.accession}>
                <span className="acc">{kindLabel(e.kind, t)}</span>
                <Link to={href(pathOf(e))}>{titleOf(e, lang)}</Link>
                {'date' in e && e.date && <span className="dim small">{day(e.date)}</span>}
              </li>
            ))}
          </ul>
        </section>
      )}
      {tags.length > 0 && <Tags tags={p.tags} />}

      {(prev || next) && (
        <nav className="neighbours small">
          {prev ? <Link to={href(`/projects/${prev.slug}`)}>← {titleOf(prev, lang)}</Link> : <span />}
          {next ? <Link to={href(`/projects/${next.slug}`)}>{titleOf(next, lang)} →</Link> : <span />}
        </nav>
      )}
    </article>
  );
}
