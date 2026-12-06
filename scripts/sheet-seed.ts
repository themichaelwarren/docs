/**
 * Create the archive tabs in the Google Sheet and fill them from
 * src/data/seed.json. Reads credentials from .dev.vars.
 *
 *   node scripts/sheet-seed.ts           # refuses if the sheet already has rows
 *   node scripts/sheet-seed.ts --force   # overwrite
 */
import { readFileSync } from 'node:fs';
import { archiveToGrids, TAB_NAMES } from '../worker/archive.ts';
import { batchUpdate, listTabs, readTabs, writeTabs, type GoogleCreds } from '../worker/google.ts';
import type { Archive } from '../src/content/types.ts';

const vars = Object.fromEntries(
  readFileSync(new URL('../.dev.vars', import.meta.url), 'utf8')
    .split('\n')
    .map((l) => /^([A-Z_]+)="?(.*?)"?$/.exec(l))
    .filter(Boolean)
    .map((m) => [m![1], m![2]]),
);
const creds: GoogleCreds = { email: vars.GOOGLE_SERVICE_ACCOUNT_EMAIL, privateKey: vars.GOOGLE_PRIVATE_KEY };
const SHEET = vars.SHEET_ID;
const seed = JSON.parse(readFileSync(new URL('../src/data/seed.json', import.meta.url), 'utf8')) as Archive;

const existing = await listTabs(creds, SHEET);
const have = new Set(existing.map((t) => t.title));

if (!process.argv.includes('--force')) {
  const present = TAB_NAMES.filter((t) => have.has(t));
  if (present.length) {
    const data = await readTabs(creds, SHEET, present);
    const filled = present.filter((t) => data[t].length > 1);
    if (filled.length) {
      console.error(`Sheet already has rows in: ${filled.join(', ')}. Re-run with --force to overwrite.`);
      process.exit(1);
    }
  }
}

const requests: unknown[] = TAB_NAMES.filter((t) => !have.has(t)).map((title) => ({ addSheet: { properties: { title, gridProperties: { frozenRowCount: 1 } } } }));
if (requests.length) await batchUpdate(creds, SHEET, requests);

// Drop the default empty "Sheet1"/"シート1" once our tabs exist
const after = await listTabs(creds, SHEET);
const stray = after.filter((t) => /^(Sheet1|シート1)$/.test(t.title));
if (stray.length) await batchUpdate(creds, SHEET, stray.map((t) => ({ deleteSheet: { sheetId: t.sheetId } })));

const grids = archiveToGrids(seed);
await writeTabs(creds, SHEET, grids);

// Bold headers
const tabs = await listTabs(creds, SHEET);
await batchUpdate(
  creds,
  SHEET,
  tabs
    .filter((t) => (TAB_NAMES as string[]).includes(t.title))
    .map((t) => ({
      repeatCell: {
        range: { sheetId: t.sheetId, startRowIndex: 0, endRowIndex: 1 },
        cell: { userEnteredFormat: { textFormat: { bold: true } } },
        fields: 'userEnteredFormat.textFormat.bold',
      },
    })),
);

console.log(Object.entries(grids).map(([t, g]) => `${t}: ${g.length - 1}`).join(', '));
