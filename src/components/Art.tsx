import type { ImgHTMLAttributes } from 'react';
import { thumb } from '../content/util';

/** Artwork at thumbnail size; falls back to the original if the thumbnail is missing. */
export default function Art({ src, size = 480, ...rest }: { src: string; size?: 480 | 1200 } & Omit<ImgHTMLAttributes<HTMLImageElement>, 'src'>) {
  const small = thumb(src, size);
  return (
    <img
      {...rest}
      src={small}
      decoding="async"
      onError={(e) => {
        if (e.currentTarget.src !== src) e.currentTarget.src = src;
      }}
    />
  );
}
