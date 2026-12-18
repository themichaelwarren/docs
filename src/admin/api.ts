/** Admin session (a Google access token in localStorage) and API helpers. */
import { THUMB_SIZES, thumbKey } from '../content/util';
export const GOOGLE_CLIENT_ID = '971402021916-kegdmiinb2thu5ujr1fftotg8er0h8h0.apps.googleusercontent.com';
/** The sign-in, kept across tabs and reloads until Google's one-hour token runs out */
const KEY = 'tmw.admin.session';
/** Last admin signed in here: Google skips the account picker for them */
const HINT = 'tmw.admin.email';

interface Session {
  token: string;
  exp: number; // ms epoch
}
function session(): Session | null {
  try {
    const x = JSON.parse(localStorage.getItem(KEY) || 'null') as Session | null;
    return x?.token && x.exp > Date.now() + 30_000 ? x : null;
  } catch {
    return null;
  }
}
export const getToken = (): string | null => session()?.token ?? null;
export const setToken = (token: string, expiresIn: number) => localStorage.setItem(KEY, JSON.stringify({ token, exp: Date.now() + expiresIn * 1000 }));
export const clearToken = () => localStorage.removeItem(KEY);
/** When the saved sign-in runs out (ms epoch) */
export const tokenExpiry = (): number | null => session()?.exp ?? null;
export const signInHint = () => localStorage.getItem(HINT) ?? undefined;
export const rememberEmail = (email: string) => localStorage.setItem(HINT, email);
/** Sign out: forget the session and have Google cancel the token */
export function signOut() {
  const t = getToken();
  if (t) fetch('https://oauth2.googleapis.com/revoke', { method: 'POST', mode: 'no-cors', body: new URLSearchParams({ token: t }) }).catch(() => undefined);
  clearToken();
}

// The server said our sign-in is no good (any more): the admin shows a "Sign in again" banner.
const expiredListeners = new Set<() => void>();
export function onAuthExpired(fn: () => void) {
  expiredListeners.add(fn);
  return () => void expiredListeners.delete(fn);
}
function authExpired() {
  clearToken();
  expiredListeners.forEach((fn) => fn());
}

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
    if (res.status === 401) authExpired();
    throw new ApiError(res.status, (data as { error?: string }).error ?? `HTTP ${res.status}`);
  }
  return data as T;
}

const SMALL = 80 * 1024 * 1024; // Worker request limit is 100 MB
const PART = 20 * 1024 * 1024; // R2 multipart: equal parts ≥ 5 MB

export interface UploadProgress {
  loaded: number; // bytes sent so far
  total: number;
}

/** PUT with byte-level progress (fetch can't report upload progress; XHR can). Rejects with AbortError when cancelled. */
function putWithProgress<T>(path: string, body: Blob, type: string, onBytes: (loaded: number) => void, signal?: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new DOMException('Upload cancelled', 'AbortError'));
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', `/api/admin${path}`);
    const token = getToken();
    if (token) xhr.setRequestHeader('authorization', `Bearer ${token}`);
    xhr.setRequestHeader('content-type', type);
    xhr.upload.onprogress = (e) => onBytes(e.loaded);
    xhr.onload = () => {
      let data: unknown = {};
      try {
        data = JSON.parse(xhr.responseText);
      } catch {
        /* not JSON */
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        onBytes(body.size);
        resolve(data as T);
      } else {
        if (xhr.status === 401) authExpired();
        reject(new ApiError(xhr.status, (data as { error?: string }).error ?? `HTTP ${xhr.status}`));
      }
    };
    xhr.onerror = () => reject(new Error('Network error while uploading'));
    xhr.onabort = () => reject(new DOMException('Upload cancelled', 'AbortError'));
    signal?.addEventListener('abort', () => xhr.abort(), { once: true });
    xhr.send(body);
  });
}

/**
 * Upload a file to R2 under `key`, reporting bytes sent as they go. Big files go up in 20 MB parts,
 * three at a time, each retried twice. Returns the public URL. Pass a signal to cancel.
 */
/** `original`: the name the file had on the person's computer (kept with the file, for reference) */
export async function upload(key: string, file: File, onProgress: (p: UploadProgress) => void, signal?: AbortSignal, original = file.name): Promise<string> {
  const type = file.type || 'application/octet-stream';
  const total = file.size;
  onProgress({ loaded: 0, total });
  if (file.size <= SMALL) {
    const r = await putWithProgress<{ url: string }>(`/upload?key=${encodeURIComponent(key)}&name=${encodeURIComponent(original)}`, file, type, (loaded) => onProgress({ loaded, total }), signal);
    return r.url;
  }
  const { uploadId } = await api<{ uploadId: string }>('/upload/start', { method: 'POST', body: JSON.stringify({ key, type, name: original }) });
  const count = Math.ceil(file.size / PART);
  const sent = new Array<number>(count).fill(0);
  const report = () => onProgress({ loaded: sent.reduce((a, b) => a + b, 0), total });
  const parts: { partNumber: number; etag: string }[] = [];
  let next = 0;
  const worker = async () => {
    while (next < count) {
      const i = next++;
      const chunk = file.slice(i * PART, Math.min(file.size, (i + 1) * PART));
      const q = `key=${encodeURIComponent(key)}&uploadId=${encodeURIComponent(uploadId)}&part=${i + 1}`;
      for (let attempt = 0; ; attempt++) {
        try {
          parts[i] = await putWithProgress(`/upload/part?${q}`, chunk, 'application/octet-stream', (b) => ((sent[i] = b), report()), signal);
          break;
        } catch (e) {
          if ((e as Error).name === 'AbortError' || attempt === 2) throw e;
          sent[i] = 0;
          report();
        }
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(3, count) }, worker));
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

/** Resize an image in the browser to fit `max` px and encode it as JPEG (which also drops camera and GPS metadata). */
export async function resizeToJpeg(file: File, max: number, quality = 0.82): Promise<Blob> {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff'; // transparent PNGs get a white backing, as on the site
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();
  return new Promise((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error('Could not encode the image'))), 'image/jpeg', quality));
}

/** Make and upload the site's thumbnails for an image just uploaded under `key`. */
export async function uploadThumbs(key: string, file: File) {
  for (const w of THUMB_SIZES) {
    const blob = await resizeToJpeg(file, w);
    await api(`/upload?key=${encodeURIComponent(thumbKey(key, w))}`, { method: 'PUT', body: blob, headers: { 'content-type': 'image/jpeg' } });
  }
}
