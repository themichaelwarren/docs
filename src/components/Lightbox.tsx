import { useEffect, useRef, useState } from 'react';
import Art from './Art';
import { useT } from '../i18n/lang';

/**
 * Artwork that opens full size over the page: click (or Enter) to open, click anywhere or Esc to close.
 * The page shows the 1200px thumbnail; the lightbox loads the original.
 */
export function ArtLightbox({ src, alt, className }: { src: string; alt: string; className?: string }) {
  const t = useT();
  const dlg = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const d = dlg.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <>
      <button className="art-open" onClick={() => setOpen(true)} aria-label={`${t.viewArtwork}: ${alt}`} title={t.viewArtwork}>
        <Art className={className} src={src} size={1200} alt={alt} />
      </button>
      <dialog ref={dlg} className="lightbox" onClose={() => setOpen(false)} onClick={() => setOpen(false)}>
        {open && <img src={src} alt={alt} />}
      </dialog>
    </>
  );
}
