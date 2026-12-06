import { useArchive } from '../content/ArchiveContext';
import { useLang, useT } from '../i18n/lang';
import { Crumbs, Md } from '../components/bits';

export function About() {
  const a = useArchive();
  const t = useT();
  const lang = useLang();
  const { about } = a;
  const bio = lang === 'ja' ? [about.bio_ja, about.bio] : [about.bio, about.bio_ja];
  return (
    <article>
      <Crumbs trail={[{ label: t.about }]} />
      <header className="page-head">
        <h1>{lang === 'ja' ? 'マイケル・ウォーレン' : 'Michael Warren'}</h1>
        <div className="dim">{lang === 'ja' ? 'Michael Warren' : 'マイケル・ウォーレン'}</div>
      </header>
      {about.image && <img className="profile" src={about.image} alt="Michael Warren" />}
      <dl className="timeline">
        {about.timeline.map((r) => (
          <div key={r.years}>
            <dt>{r.years}</dt>
            <dd>{r.place}</dd>
          </div>
        ))}
      </dl>
      <hr />
      <Md md={bio[0]} />
      <hr />
      <Md md={bio[1]} className="dim" />
    </article>
  );
}

export function Contact() {
  const a = useArchive();
  const t = useT();
  return (
    <article>
      <Crumbs trail={[{ label: t.contact }]} />
      <header className="page-head">
        <h1>{t.contact}</h1>
      </header>
      <iframe className="contact-form" src={a.site.contact_form} title={t.contact} loading="lazy" />
    </article>
  );
}
