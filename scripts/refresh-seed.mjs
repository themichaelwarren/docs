#!/usr/bin/env node
/**
 * Refresh src/data/seed.json from the live site's /api/content (the Google Sheet as the Worker serves it).
 * The seed is only a fallback now: pages arrive with the live archive inlined, and the app loads the seed
 * (as its own chunk) only if that and /api/content both fail. Usage: node scripts/refresh-seed.mjs [origin]
 */
import { writeFileSync } from 'node:fs';
const origin = process.argv[2] ?? 'https://themichaelwarren.com';
const res = await fetch(`${origin}/api/content`, { headers: { accept: 'application/json' } });
if (!res.ok) throw new Error(`${origin}/api/content: ${res.status}`);
const a = await res.json();
if (!a?.songs?.length || !a?.mixes?.length) throw new Error('That does not look like the archive; seed left as it was.');
writeFileSync(new URL('../src/data/seed.json', import.meta.url), JSON.stringify(a, null, 2) + '\n');
console.log(`seed.json: ${a.mixes.length} mixes, ${a.songs.length} songs, ${a.news.length} news, ${a.bands.length} bands, ${a.reads.length} reads, ${a.shows?.length ?? 0} shows, ${a.went?.length ?? 0} went`);
