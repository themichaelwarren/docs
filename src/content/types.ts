export type Lang = 'en' | 'ja';

/** Fields every archive entry carries — the "record" line. */
export interface Recorded {
  accession: string; // e.g. MIX-027 — stable catalogue number
  added: string | null; // ISO timestamp the entry entered the archive
  updated: string | null; // ISO timestamp of last change
}

export interface Track {
  n: number;
  artist: string;
  title: string;
  time: string; // "mm:ss" or "h:mm:ss" offset into the mix
}

export interface Song extends Recorded {
  kind: 'song';
  slug: string;
  title: string;
  title_ja: string;
  date: string; // release / recording date YYYY-MM-DD
  description: string;
  description_ja: string;
  tags: string[];
  image: string;
  audio: string;
  notes: string; // markdown
  notes_ja: string;
  lyrics: string;
  band: string; // band slug, optional
}

export interface Mix extends Recorded {
  kind: 'mix';
  slug: string;
  title: string;
  title_ja: string;
  date: string;
  description: string;
  description_ja: string;
  tags: string[];
  image: string;
  audio: string;
  notes: string;
  notes_ja: string;
  tracks: Track[];
}

export interface Band extends Recorded {
  kind: 'band';
  slug: string;
  title: string;
  title_ja: string;
  order: number;
  description: string;
  description_ja: string;
  url: string;
  years: string;
}

export interface NewsPost extends Recorded {
  kind: 'news';
  slug: string;
  title: string;
  title_ja: string;
  date: string;
  body: string;
  body_ja: string;
  tags: string[];
}

export interface Read {
  kind: 'read';
  accession: string;
  title: string;
  url: string;
  note: string;
}

export interface About {
  timeline: { years: string; place: string; place_ja?: string }[];
  bio: string;
  bio_ja: string;
  image: string;
}

/** One show, from the sheet's shows tab. Not an Entry: shows have no page of their own (yet). */
export interface Show {
  accession: string; // SHOW-001
  date: string; // YYYY-MM-DD (or YYYY-MM / YYYY when unsure)
  city: string;
  venue: string;
  bands: string[]; // band slugs (link to the band) or plain names such as "Solo"
  event: string; // festival, tour or event name
  setlist: string; // one song per line
  notes: string; // markdown
}

/** A concert Michael went to (not one he played), from the sheet's went tab: the "Went to" page. */
export interface Went {
  accession: string; // WENT-001
  date: string; // YYYY-MM-DD (or YYYY-MM / YYYY when unsure)
  artists: string[]; // as written, in billing order
  venue: string;
  city: string;
  link: string; // setlist.fm, Songkick…
  notes: string; // markdown
}

export interface SiteSettings {
  epigraph: string;
  epigraph_by: string;
  contact_form: string;
  instagram: string;
}

export interface Archive {
  generated: string;
  source: string;
  /** Japanese names for tags (tag → name). Tags without one show in English. */
  tags_ja?: Record<string, string>;
  site: SiteSettings;
  about: About;
  news: NewsPost[];
  songs: Song[];
  mixes: Mix[];
  bands: Band[];
  reads: Read[];
  /** Every show played, newest first. Optional: older caches and the seed have none. */
  shows?: Show[];
  /** Concerts Michael went to, newest first. Optional like shows. */
  went?: Went[];
}

export type Entry = Song | Mix | Band | NewsPost;
