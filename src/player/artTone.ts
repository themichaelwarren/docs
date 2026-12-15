/**
 * The cover's own colour, for the full-screen player's backdrop: a hue and a gentle saturation
 * (CSS picks the lightness, so it suits light and dark). Read from a small copy of the art that
 * the site itself serves (/api/art), since the media host doesn't let pages read its pixels.
 */
import { useEffect, useState } from 'react';
import { thumb } from '../content/util';

export interface Tone {
  h: number;
  s: number; // per cent
}
const known = new Map<string, Tone | null>();
const MEDIA = 'https://media.themichaelwarren.com/';

/** Average the picture, colourful pixels counting for more than grey, black or white ones */
export function toneOf(data: Uint8ClampedArray): Tone {
  let r = 0, g = 0, b = 0, sum = 0;
  for (let i = 0; i < data.length; i += 4) {
    const [x, y, z] = [data[i], data[i + 1], data[i + 2]];
    const chroma = Math.max(x, y, z) - Math.min(x, y, z);
    const w = 0.05 + (chroma / 255) ** 2;
    r += x * w;
    g += y * w;
    b += z * w;
    sum += w;
  }
  r /= sum * 255;
  g /= sum * 255;
  b /= sum * 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  const l = (max + min) / 2;
  const h = !d ? 0 : max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  const s = !d ? 0 : d / (1 - Math.abs(2 * l - 1));
  // muted: never more than about a third saturated; a black-and-white cover stays grey
  return { h: Math.round(h * 60), s: Math.round(Math.min(0.34, s * 0.7) * 100) };
}

export function useArtTone(image: string | undefined): Tone | null {
  const [tone, setTone] = useState<Tone | null>(() => (image ? (known.get(image) ?? null) : null));
  useEffect(() => {
    if (!image) return setTone(null);
    if (known.has(image)) return setTone(known.get(image)!);
    const small = thumb(image, 480);
    if (!small.startsWith(MEDIA)) return setTone(null);
    let live = true;
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = c.height = 24;
      const x = c.getContext('2d', { willReadFrequently: true });
      if (!x) return;
      x.drawImage(img, 0, 0, 24, 24);
      const found = toneOf(x.getImageData(0, 0, 24, 24).data);
      known.set(image, found);
      if (live) setTone(found);
    };
    img.onerror = () => live && setTone(null);
    img.src = `/api/art?k=${encodeURIComponent(decodeURIComponent(small.slice(MEDIA.length)))}`;
    return () => {
      live = false;
    };
  }, [image]);
  return tone;
}
