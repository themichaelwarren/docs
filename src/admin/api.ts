/** Admin session (Google ID token in sessionStorage) and API helpers. */
import { THUMB_SIZES, thumbKey } from '../content/util';
export const GOOGLE_CLIENT_ID = '971402021916-kegdmiinb2thu5ujr1fftotg8er0h8h0.apps.googleusercontent.com';
const KEY = 'tmw.admin.token';

export function getToken(): string | null {
  const raw = sessionStorage.getItem(KEY);
  if (!raw) return null;
  try {
    const payload = JSON.parse(atob(raw.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    if (payload.exp * 1000 < Date.now() + 30_000) {
      sessionStorage.removeItem(KEY);
      return null;
    }
    return raw;
  } catch {
    return null;
  }
}
export const setToken = (t: string) => sessionStorage.setItem(KEY, t);
export const clearToken = () => sessionStorage.removeItem(KEY);

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getToken();
  const res = await fetch(`/api/admin${path}`, {
    ...init,
    headers: {
      ...(init.body && !(init.body instanceof Blob) ? { 'content-type': 'application/json' } : {}),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(init.headers ?? {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401) clearToken();
    throw new ApiError(res.status, (data as { error?: string }).error ?? `HTTP ${res.status}`);
  }
  return data as T;
}

const SMALL = 80 * 1024 * 1024; // Worker request limit is 100 MB
const PART = 20 * 1024 * 1024; // R2 multipart: equal parts ≥ 5 MB

/** Upload a file to R2 under `key`, reporting progress 0–1. Returns the public URL. */
export async function upload(key: string, file: File, onProgress: (p: number) => void): Promise<string> {
  const type = file.type || 'application/octet-stream';
  if (file.size <= SMALL) {
    onProgress(0.05);
    const r = await api<{ url: string }>(`/upload?key=${encodeURIComponent(key)}`, { method: 'PUT', body: file, headers: { 'content-type': type } });
    onProgress(1);
    return r.url;
  }
  const { uploadId } = await api<{ uploadId: string }>('/upload/start', { method: 'POST', body: JSON.stringify({ key, type }) });
  const parts: { partNumber: number; etag: string }[] = [];
  const total = Math.ceil(file.size / PART);
  for (let i = 0; i < total; i++) {
    const chunk = file.slice(i * PART, Math.min(file.size, (i + 1) * PART));
    const q = `key=${encodeURIComponent(key)}&uploadId=${encodeURIComponent(uploadId)}&part=${i + 1}`;
    let part: { partNumber: number; etag: string } | null = null;
    for (let attempt = 0; attempt < 3 && !part; attempt++) {
      try {
        part = await api(`/upload/part?${q}`, { method: 'PUT', body: chunk, headers: { 'content-type': 'application/octet-stream' } });
      } catch (e) {
        if (attempt === 2) throw e;
      }
    }
    parts.push(part!);
    onProgress((i + 1) / total);
  }
  const r = await api<{ url: string }>('/upload/complete', { method: 'POST', body: JSON.stringify({ key, uploadId, parts }) });
  return r.url;
}

/**
 * A SongShift playlist export (Apple Music → text):
 *   ***playlist*** | SongShift | 02-07-2022 20:38 | MIX NAME | description or n/a | Apple Music | id
 *   Song Title | Artist | Album |  applemusic | 123456
 * Returns null when the text isn't one.
 */
export function parseSongShift(text: string): { title: string; description: string; tracks: { n: number; artist: string; title: string; time: string }[] } | null {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (!lines.length || !/^\*{3}playlist\*{3}\s*\|/i.test(lines[0])) return null;
  const head = lines[0].split('|').map((c) => c.trim());
  const desc = head[4] ?? '';
  return {
    title: (head[3] ?? '').trim(),
    // SongShift fills in "n/a" or its own note when the playlist had no description
    description: /^n\/?a$/i.test(desc) || /transferred with songshift/i.test(desc) ? '' : desc,
    tracks: lines
      .slice(1)
      .map((l) => l.split('|').map((c) => c.trim()))
      .filter((c) => c.length >= 2 && (c[0] || c[1]))
      .map((c, i) => ({ n: i + 1, artist: c[1], title: c[0], time: '' })),
  };
}

/** Paste anything tracklist-ish → rows. Handles markdown tables, TSV/spreadsheet
 *  pastes, and "0:00 Artist - Title" / "1. Artist – Title (3:21)" lines. */
export function parseTracklist(text: string): { n: number; artist: string; title: string; time: string }[] {
  const songShift = parseSongShift(text);
  if (songShift) return songShift.tracks;
  const TIME = /\b(\d{1,2}:\d{2}(?::\d{2})?(?:\.\d)?)\b/; // tenths too: 12:34.7
  const out: { n: number; artist: string; title: string; time: string }[] = [];
  for (let line of text.split('\n')) {
    line = line.trim();
    if (!line || /^\|?\s*:?-{2,}/.test(line) || /^\|?\s*(track|#)\s*\|/i.test(line)) continue;
    let cells: string[];
    if (line.startsWith('|')) cells = line.split('|').slice(1, -1).map((c) => c.trim());
    else if (line.includes('\t')) cells = line.split('\t').map((c) => c.trim());
    else {
      const time = TIME.exec(line)?.[1] ?? '';
      const rest = line
        .replace(time, '')
        .replace(/^\s*\d{1,3}[.)\s-]+\s*/, '')
        .replace(/[()[\]]/g, '')
        .trim();
      const [artist, ...title] = rest.split(/\s+[-–—]\s+/);
      out.push({ n: out.length + 1, artist: artist?.trim() ?? '', title: title.join(' - ').trim(), time });
      continue;
    }
    if (/^\d+$/.test(cells[0] ?? '')) cells = cells.slice(1);
    const timeIdx = cells.findIndex((c) => TIME.test(c) && c.replace(TIME, '').trim() === '');
    const time = timeIdx >= 0 ? cells.splice(timeIdx, 1)[0] : '';
    out.push({ n: out.length + 1, artist: cells[0] ?? '', title: cells.slice(1).join(' ').trim(), time });
  }
  return out.filter((t) => t.artist || t.title);
}

/** Resize an image in the browser to fit `max` px and encode it as JPEG. */
async function resizeToJpeg(file: File, max: number): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff'; // transparent PNGs get a white backing, as on the site
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();
  return new Promise((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error('Could not encode thumbnail'))), 'image/jpeg', 0.82));
}

/** Make and upload the site's thumbnails for an image just uploaded under `key`. */
export async function uploadThumbs(key: string, file: File) {
  for (const w of THUMB_SIZES) {
    const blob = await resizeToJpeg(file, w);
    await api(`/upload?key=${encodeURIComponent(thumbKey(key, w))}`, { method: 'PUT', body: blob, headers: { 'content-type': 'image/jpeg' } });
  }
}
