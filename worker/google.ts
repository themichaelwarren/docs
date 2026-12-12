/**
 * Google service-account auth, Sheets read/write, and Google sign-in
 * (ID token) verification — Web Crypto only, so it runs in the Worker and
 * in Node scripts alike.
 */

export interface GoogleCreds {
  email: string;
  privateKey: string; // PEM; literal "\n" sequences are accepted
}

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const SHEETS = 'https://sheets.googleapis.com/v4/spreadsheets';

const b64url = (data: ArrayBuffer | Uint8Array | string) => {
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : new Uint8Array(data);
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

const b64urlDecode = (s: string) => {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
};

function pemToDer(pem: string): ArrayBuffer {
  const body = pem
    .replace(/\\n/g, '\n')
    .replace(/-----(BEGIN|END) PRIVATE KEY-----/g, '')
    .replace(/\s+/g, '');
  return b64urlDecode(body.replace(/\+/g, '-').replace(/\//g, '_')).buffer as ArrayBuffer;
}

let cached: { token: string; exp: number; email: string } | null = null;

export async function accessToken(creds: GoogleCreds): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  if (cached && cached.email === creds.email && cached.exp - 60 > now) return cached.token;
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claims = b64url(
    JSON.stringify({
      iss: creds.email,
      scope: 'https://www.googleapis.com/auth/spreadsheets',
      aud: TOKEN_URL,
      iat: now,
      exp: now + 3600,
    }),
  );
  const key = await crypto.subtle.importKey('pkcs8', pemToDer(creds.privateKey), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(`${header}.${claims}`));
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${header}.${claims}.${b64url(sig)}` }),
  });
  const json = (await res.json()) as { access_token?: string; expires_in?: number; error_description?: string };
  if (!json.access_token) throw new Error(`Google auth failed: ${json.error_description ?? res.status}`);
  cached = { token: json.access_token, exp: now + (json.expires_in ?? 3600), email: creds.email };
  return json.access_token;
}

async function api<T>(creds: GoogleCreds, url: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: { authorization: `Bearer ${await accessToken(creds)}`, 'content-type': 'application/json', ...(init.headers ?? {}) },
  });
  if (!res.ok) throw new Error(`Sheets ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return (await res.json()) as T;
}

export type Grid = string[][];

/** Read several whole tabs in one request. Missing tabs come back empty. */
export async function readTabs(creds: GoogleCreds, sheetId: string, tabs: string[]): Promise<Record<string, Grid>> {
  const qs = tabs.map((t) => `ranges=${encodeURIComponent(`'${t}'`)}`).join('&');
  const json = await api<{ valueRanges: { range: string; values?: Grid }[] }>(creds, `${SHEETS}/${sheetId}/values:batchGet?${qs}&valueRenderOption=UNFORMATTED_VALUE`);
  const out: Record<string, Grid> = {};
  tabs.forEach((t, i) => (out[t] = (json.valueRanges[i]?.values ?? []).map((r) => r.map((c) => (c == null ? '' : String(c))))));
  return out;
}

export async function listTabs(creds: GoogleCreds, sheetId: string): Promise<{ title: string; sheetId: number }[]> {
  const json = await api<{ sheets: { properties: { title: string; sheetId: number } }[] }>(creds, `${SHEETS}/${sheetId}?fields=sheets.properties`);
  return json.sheets.map((s) => s.properties);
}

export async function batchUpdate(creds: GoogleCreds, sheetId: string, requests: unknown[]) {
  return api(creds, `${SHEETS}/${sheetId}:batchUpdate`, { method: 'POST', body: JSON.stringify({ requests }) });
}

/** Overwrite whole tabs (clears first). */
/** Add rows to the end of a tab (no read-modify-write, so two at once can't clobber each other). */
export async function appendRows(creds: GoogleCreds, sheetId: string, tab: string, rows: Grid) {
  await api(creds, `${SHEETS}/${sheetId}/values/${encodeURIComponent(`'${tab}'!A1`)}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`, {
    method: 'POST',
    body: JSON.stringify({ values: rows }),
  });
}

export async function writeTabs(creds: GoogleCreds, sheetId: string, data: Record<string, Grid>) {
  const ranges = Object.keys(data).map((t) => `'${t}'`);
  await api(creds, `${SHEETS}/${sheetId}/values:batchClear`, { method: 'POST', body: JSON.stringify({ ranges }) });
  await api(creds, `${SHEETS}/${sheetId}/values:batchUpdate`, {
    method: 'POST',
    body: JSON.stringify({
      valueInputOption: 'RAW',
      data: Object.entries(data).map(([t, values]) => ({ range: `'${t}'!A1`, values })),
    }),
  });
}

// ---------- Google sign-in (ID token) ----------

interface Jwk {
  kid: string;
  n: string;
  e: string;
  kty: string;
  alg: string;
}
let certs: { keys: Jwk[]; exp: number } | null = null;

async function googleKeys(): Promise<Jwk[]> {
  if (certs && certs.exp > Date.now()) return certs.keys;
  const res = await fetch('https://www.googleapis.com/oauth2/v3/certs');
  const maxAge = Number(/max-age=(\d+)/.exec(res.headers.get('cache-control') ?? '')?.[1] ?? 3600);
  const json = (await res.json()) as { keys: Jwk[] };
  certs = { keys: json.keys, exp: Date.now() + maxAge * 1000 };
  return json.keys;
}

/** Checked access tokens, until they run out (an upload makes many requests with one) */
const checked = new Map<string, { email: string; until: number }>();
/** Verify a Google access token with Google: it must be live, issued to this site, for a verified email. */
export async function verifyAccessToken(token: string, clientId: string): Promise<string> {
  const hit = checked.get(token);
  if (hit && hit.until > Date.now()) return hit.email;
  const res = await fetch('https://oauth2.googleapis.com/tokeninfo', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ access_token: token }) });
  if (!res.ok) throw new Error('token expired or unknown');
  const info = (await res.json()) as { aud?: string; expires_in?: string; email?: string; email_verified?: string | boolean };
  // Without this, a token any other app got for an admin's account would open the admin
  if (info.aud !== clientId) throw new Error('wrong audience');
  const left = Number(info.expires_in ?? 0);
  if (left <= 0) throw new Error('token expired');
  if (!info.email || String(info.email_verified) !== 'true') throw new Error('no verified email');
  if (checked.size > 50) checked.clear();
  const email = info.email.toLowerCase();
  checked.set(token, { email, until: Date.now() + Math.min(left, 300) * 1000 });
  return email;
}

/** Verify a Google ID token; returns the verified email or throws. */
export async function verifyIdToken(token: string, clientId: string): Promise<string> {
  const [h, p, s] = token.split('.');
  if (!h || !p || !s) throw new Error('malformed token');
  const header = JSON.parse(new TextDecoder().decode(b64urlDecode(h))) as { kid: string; alg: string };
  const payload = JSON.parse(new TextDecoder().decode(b64urlDecode(p))) as {
    iss: string;
    aud: string;
    exp: number;
    email?: string;
    email_verified?: boolean;
  };
  const jwk = (await googleKeys()).find((k) => k.kid === header.kid);
  if (!jwk || header.alg !== 'RS256') throw new Error('unknown signing key');
  const key = await crypto.subtle.importKey('jwk', { kty: jwk.kty, n: jwk.n, e: jwk.e, alg: 'RS256', ext: true }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64urlDecode(s), new TextEncoder().encode(`${h}.${p}`));
  if (!ok) throw new Error('bad signature');
  if (payload.aud !== clientId) throw new Error('wrong audience');
  if (!['accounts.google.com', 'https://accounts.google.com'].includes(payload.iss)) throw new Error('wrong issuer');
  if (payload.exp * 1000 < Date.now()) throw new Error('token expired');
  if (!payload.email || !payload.email_verified) throw new Error('no verified email');
  return payload.email.toLowerCase();
}
