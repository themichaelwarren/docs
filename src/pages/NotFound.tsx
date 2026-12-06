import { Link } from 'react-router-dom';
import { useHref, useT } from '../i18n/lang';

export default function NotFound() {
  const t = useT();
  const href = useHref();
  return (
    <article className="not-found">
      <h1>404</h1>
      <p>{t.notFound}</p>
      <Link to={href('/')}>← {t.back}</Link>
    </article>
  );
}
