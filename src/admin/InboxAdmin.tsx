import { useCallback, useEffect, useState } from 'react';
import { stamp } from '../content/util';
import { keyTip } from '../components/Shortcuts';
import { api } from './api';

export interface Message {
  id: string;
  received: string;
  name: string;
  email: string;
  topic: string;
  message: string;
  lang: string;
  page: string;
  status: string; // new | read | archived
}

export const TOPIC_LABEL: Record<string, string> = { music: 'Music / collaboration', dj: 'DJ booking', other: 'Something else' };

export const loadMessages = () => api<{ messages: Message[] }>('/messages').then((r) => r.messages);

/** Messages from the Contact form: newest first; open one to mark it read, reply by email, archive. */
export default function InboxAdmin({ onCount }: { onCount: (unread: number) => void }) {
  const [list, setList] = useState<Message[] | null>(null);
  const [show, setShow] = useState<'inbox' | 'archived'>('inbox');
  const [open, setOpen] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const reload = useCallback(
    () =>
      loadMessages()
        .then((m) => {
          setList(m);
          onCount(m.filter((x) => x.status === 'new').length);
        })
        .catch((e) => setErr((e as Error).message)),
    [onCount],
  );
  useEffect(() => {
    reload();
  }, [reload]);

  const setStatus = async (m: Message, status: string) => {
    setList((xs) => xs?.map((x) => (x.id === m.id ? { ...x, status } : x)) ?? null); // show it at once
    try {
      await api('/messages', { method: 'POST', body: JSON.stringify({ id: m.id, status }) });
    } catch (e) {
      setErr((e as Error).message);
    }
    reload();
  };

  const toggle = (m: Message) => {
    setOpen(open === m.id ? null : m.id);
    if (m.status === 'new') setStatus(m, 'read');
  };

  const reply = (m: Message) => {
    const quoted = m.message
      .split('\n')
      .map((l) => `> ${l}`)
      .join('\n');
    const subject = m.lang === 'ja' ? 'お問い合わせありがとうございます' : `Re: your message (${TOPIC_LABEL[m.topic] ?? 'themichaelwarren.com'})`;
    return `mailto:${encodeURIComponent(m.email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(`\n\n${m.name} wrote on ${stamp(m.received)}:\n${quoted}`)}`;
  };

  const shown = (list ?? []).filter((m) => (show === 'archived' ? m.status === 'archived' : m.status !== 'archived'));
  const nArchived = (list ?? []).filter((m) => m.status === 'archived').length;

  return (
    <div className="inbox">
      <h1>
        Inbox{' '}
        <span className="seg small">
          <button className={show === 'inbox' ? 'is-on' : ''} onClick={() => setShow('inbox')}>
            Inbox
          </button>
          <button className={show === 'archived' ? 'is-on' : ''} onClick={() => setShow('archived')}>
            Archived · {nArchived}
          </button>
        </span>
      </h1>
      <p className="dim small">Messages from the Contact form. They’re kept in the sheet’s private messages tab (never on the public site).</p>
      {err && <p className="admin-error">{err}</p>}
      {!list ? (
        <p className="dim">Loading…</p>
      ) : !shown.length ? (
        <p className="dim">{show === 'archived' ? 'Nothing archived.' : 'No messages yet.'}</p>
      ) : (
        <ul className="inbox-list admin-card">
          {shown.map((m) => (
            <li key={m.id} className={`${m.status === 'new' ? 'is-new' : ''}${open === m.id ? ' is-open' : ''}`}>
              <button className="inbox-row" onClick={() => toggle(m)} aria-expanded={open === m.id}>
                <span className="inbox-dot" aria-hidden="true" />
                <span className="inbox-from">{m.name}</span>
                <span className="inbox-topic dim">{TOPIC_LABEL[m.topic] ?? m.topic}</span>
                <span className="inbox-snippet dim">{m.message.replace(/\s+/g, ' ').slice(0, 120)}</span>
                <span className="inbox-when dim">{stamp(m.received).slice(0, 16)}</span>
              </button>
              {open === m.id && (
                <div className="inbox-body">
                  <p className="small">
                    <a href={`mailto:${m.email}`}>{m.email}</a> · {m.lang === 'ja' ? '日本語のページから' : 'from the English site'}
                    {m.page && <> · {m.page}</>}
                  </p>
                  <div className="inbox-text">{m.message}</div>
                  <p className="inbox-actions">
                    <a className="play-btn small" href={reply(m)} {...keyTip('Opens your email app with the message quoted')}>
                      Reply by email
                    </a>
                    {m.status === 'archived' ? (
                      <button className="tool-btn small" onClick={() => setStatus(m, 'read')}>
                        Move to inbox
                      </button>
                    ) : (
                      <>
                        <button className="tool-btn small" onClick={() => setStatus(m, 'archived')}>
                          Archive
                        </button>
                        <button className="linkish dim small" onClick={() => setStatus(m, 'new')}>
                          Mark unread
                        </button>
                      </>
                    )}
                  </p>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
