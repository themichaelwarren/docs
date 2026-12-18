import { SUPPORT_URL } from '../content/util';
import { useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useArchive } from '../content/ArchiveContext';
import { useLang, useT } from '../i18n/lang';
import { Crumbs, FallbackNote, Md, ImageSource } from '../components/bits';

export function About() {
  const a = useArchive();
  const t = useT();
  const lang = useLang();
  const { about } = a;
  // Each language has its own page: the Japanese bio on /ja, the English on /en (the other one only if this one is empty)
  const own = lang === 'ja' ? about.bio_ja : about.bio;
  const bio = own.trim() ? own : lang === 'ja' ? about.bio : about.bio_ja;
  return (
    <article>
      <Crumbs trail={[{ label: t.about }]} />
      <header className="page-head">
        <h1>{lang === 'ja' ? 'マイケル・ウォーレン' : 'Michael Warren'}</h1>
        <div className="dim">{lang === 'ja' ? 'Michael Warren' : 'マイケル・ウォーレン'}</div>
      </header>
      <AboutNow />
      {about.image && <img className="profile" src={about.image} alt="Michael Warren" />}
      {about.image && <ImageSource label={about.image_source} url={about.image_source_url} />}
      <dl className="timeline">
        {about.timeline.map((r) => (
          <div key={r.years}>
            <dt>{r.years}</dt>
            <dd>{(lang === 'ja' && r.place_ja) || r.place}</dd>
          </div>
        ))}
      </dl>
      <hr />
      {lang === 'ja' && !own.trim() && <FallbackNote show />}
      <Md md={bio} />
      <p className="about-support">
        {t.supportAbout}<a href={SUPPORT_URL} target="_blank" rel="noopener">{t.supportAboutLink}</a>{t.supportAboutEnd}
      </p>
    </article>
  );
}

/** "Now" at the top of About: what I'm up to these days, dated. Each language falls back to the other. */
function AboutNow() {
  const { about } = useArchive();
  const t = useT();
  const lang = useLang();
  const own = ((lang === 'ja' ? about.now_ja : about.now) ?? '').trim();
  const text = own || ((lang === 'ja' ? about.now : about.now_ja) ?? '').trim();
  if (!text) return null;
  const d = about.now_date && /^\d{4}-\d{2}/.test(about.now_date) ? new Date(`${about.now_date.slice(0, 7)}-01T00:00:00`) : null;
  const when = d ? d.toLocaleDateString(lang === 'ja' ? 'ja-JP' : 'en-US', { year: 'numeric', month: 'long' }) : '';
  return (
    <section className="about-now">
      <h2>
        {t.now}
        {when && <span className="dim small"> · {when}</span>}
      </h2>
      {!own && <FallbackNote show />}
      <Md md={text} />
    </section>
  );
}

export function Contact() {
  const t = useT();
  const lang = useLang();
  const [params] = useSearchParams();
  const opened = useRef(Date.now());
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [err, setErr] = useState('');
  const pre = params.get('topic');
  const [f, setF] = useState({ name: '', email: '', topic: pre === 'dj' || pre === 'music' ? pre : 'music', message: '', website: '' });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setState('sending');
    setErr('');
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ...f, lang, page: document.referrer ? new URL(document.referrer).pathname : '', elapsed: Date.now() - opened.current }),
      });
      if (!res.ok) throw new Error(((await res.json().catch(() => ({}))) as { error?: string }).error || t.contactError);
      setState('sent');
    } catch (x) {
      setErr((x as Error).message || t.contactError);
      setState('error');
    }
  };

  return (
    <article className="contact">
      <Crumbs trail={[{ label: t.contact }]} />
      <header className="page-head">
        <h1>{t.contact}</h1>
        <p className="dim">{t.contactIntro}</p>
      </header>
      {state === 'sent' ? (
        <div className="contact-sent" role="status">
          <p>{t.contactThanks}</p>
          <button
            className="linkish"
            onClick={() => {
              setF((x) => ({ ...x, message: '' }));
              opened.current = Date.now();
              setState('idle');
            }}
          >
            {t.contactAnother}
          </button>
        </div>
      ) : (
        <form className="contact-form" onSubmit={send}>
          <label>
            <span>{t.contactName}</span>
            <input required autoComplete="name" value={f.name} onChange={set('name')} maxLength={200} />
          </label>
          <label>
            <span>{t.contactEmail}</span>
            <input required type="email" autoComplete="email" value={f.email} onChange={set('email')} maxLength={200} />
          </label>
          <fieldset>
            <legend>{t.contactTopic}</legend>
            {(
              [
                ['music', t.topicMusic],
                ['dj', t.topicDj],
                ['other', t.topicOther],
              ] as const
            ).map(([v, label]) => (
              <label key={v} className="contact-topic">
                <input type="radio" name="topic" value={v} checked={f.topic === v} onChange={set('topic')} /> {label}
              </label>
            ))}
          </fieldset>
          <label>
            <span>{t.contactMessage}</span>
            <textarea required rows={7} value={f.message} onChange={set('message')} maxLength={5000} />
          </label>
          {/* Left empty by people; bots fill it in */}
          <label className="contact-trap" aria-hidden="true">
            Website <input tabIndex={-1} autoComplete="off" value={f.website} onChange={set('website')} />
          </label>
          <p>
            <button className="play-btn" type="submit" disabled={state === 'sending'}>
              {state === 'sending' ? t.contactSending : t.contactSend}
            </button>{' '}
            {state === 'error' && <span className="admin-error" role="alert">{err}</span>}
          </p>
        </form>
      )}
    </article>
  );
}
