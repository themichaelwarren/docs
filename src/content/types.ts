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
  /** Where the artwork came from: a label and, optionally, a link (shown small under the picture) */
  image_source?: string;
  image_source_url?: string;
  /** Only in the admin's copy of the archive, never on the public site: private notes, and the names the files had when uploaded */
  admin_notes?: string;
  image_file?: string;
  audio_file?: string;
}

export interface Mix extends Recorded {
  kind: 'mix';
  slug: string;
  title: string;
  title_ja: string;
  date: string;
  /** Mixes that belong together (STAY HOME, ALPHABET BOX…): the series' name, the same on each */
  series?: string;
  description: string;
  description_ja: string;
  tags: string[];
  image: string;
  audio: string;
  notes: string;
  notes_ja: string;
  tracks: Track[];
  image_source?: string;
  image_source_url?: string;
  admin_notes?: string;
  image_file?: string;
  audio_file?: string;
}

/** A record Michael released or worked on (the sheet's albums tab); its tracklist lives in the tracks tab like a mix's. */
export interface Album extends Recorded {
  kind: 'album';
  slug: string;
  title: string;
  title_ja: string;
  date: string; // release (or recording) date: YYYY, YYYY-MM or YYYY-MM-DD
  format: string; // LP or EP ('' if not set)
  band: string; // band slug, or a plain name
  role: string; // what Michael did on it: guitar, producer…
  description: string;
  description_ja: string;
  tags: string[];
  image: string;
  audio: string;
  link: string; // where to buy or stream it
  notes: string;
  notes_ja: string;
  tracks: Track[];
  image_source?: string;
  image_source_url?: string;
  admin_notes?: string;
  image_file?: string;
  audio_file?: string;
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
  image_source?: string;
  image_source_url?: string;
  /** Admin's copy only: the name the photo had when uploaded */
  image_file?: string;
  /** What I'm up to these days, shown at the top of About, and when it was last written (YYYY-MM-DD). Optional: older caches have none. */
  now?: string;
  now_ja?: string;
  now_date?: string;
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
  /** The front page's links, in order (Admin → Front page); empty means the built-in list. */
  front_links?: import('./front').FrontLink[];
  /** Where the front page's background comes from; empty means photos, or mix covers until there are photos. */
  front_bg?: import('./front').FrontBg;
  /** The picture shown when the front page is shared (Admin → Front page); empty: the newest mix or song cover */
  share_image?: string;
  /** The words at the top of Repeats (Admin → Repeats); empty: the built-in line */
  repeats_blurb?: string;
  repeats_blurb_ja?: string;
}

/** A photo for the front page's background (the sheet's images tab). */
export interface Picture {
  accession: string;
  image: string;
  caption: string;
  caption_ja: string;
  image_source?: string;
  image_source_url?: string;
  image_file?: string;
}

/** A line for the front page (the sheet's thoughts tab): a quote, an ideal, a thought; one is picked at random. */
export interface Thought {
  accession: string;
  text: string;
  text_ja: string;
  by: string;
}

/** One line of the changelog (the sheet's changelog tab): what changed on the site, and when. */
export interface ChangeEntry {
  accession: string;
  date: string;
  text: string;
  text_ja: string;
}

/** A project (the sheet's projects tab): a festival, a website, anything bigger than one record, told as a case study. */
export interface Project {
  accession: string;
  slug: string;
  title: string;
  title_ja: string;
  years: string; // "2012–2019"
  role: string; // what I did: "Organiser"
  role_ja: string;
  summary: string; // one or two lines, for the card and the top of the page
  summary_ja: string;
  image: string; // cover
  image_source?: string;
  image_source_url?: string;
  image_file?: string;
  link: string; // its own site, if it has one
  band: string; // band slug, when it's about one of the bands
  tags: string[]; // shared with songs, mixes, news… to list what's related
  body: string; // the case study, Markdown with pictures
  body_ja: string;
  gallery: string[]; // more photos, shown as a strip under the text
  /** Credit for a photo in the strip, by its URL */
  gallery_credits?: Record<string, { label?: string; url?: string }>;
  order: number;
  added: string | null;
  updated: string | null;
}

/** Someone on the Hero Wall (the sheet's heroes tab): heroes, and the teachers among them. */
export interface Hero {
  accession: string; // HERO-001
  name: string;
  name_ja: string;
  group: string; // 'teachers' or empty (heroes)
  years: string; // e.g. 1956–2011
  image: string;
  note: string; // markdown
  note_ja: string;
  credit: string; // photo credit
  credit_url: string; // where the photo came from
  order: number;
}

/** What I've written about an artist in the mixes (the sheet's artists tab). `artist` is the tracklists' spelling. */
export interface Artist {
  artist: string;
  name_en: string;
  name_ja: string;
  blurb: string;
  blurb_ja: string;
  links: string[];
  /** Other spellings that look alike but are someone else */
  not_same: string[];
}

/** What I've written about a mix series (the sheet's series tab) */
export interface SeriesNote {
  name: string;
  blurb: string;
  blurb_ja: string;
}

export interface Archive {
  series?: SeriesNote[];
  artists?: Artist[];
  generated: string;
  source: string;
  /** Japanese names for tags (tag → name). Tags without one show in English. */
  tags_ja?: Record<string, string>;
  site: SiteSettings;
  about: About;
  news: NewsPost[];
  songs: Song[];
  mixes: Mix[];
  /** Records released or worked on. Optional: older caches and the seed have none. */
  albums?: Album[];
  bands: Band[];
  reads: Read[];
  /** Every show played, newest first. Optional: older caches and the seed have none. */
  shows?: Show[];
  /** Concerts Michael went to, newest first. Optional like shows. */
  went?: Went[];
  /** Photos for the front page's background, one picked at random. Optional. */
  images?: Picture[];
  /** Lines for the front page, one picked at random. Optional. */
  thoughts?: Thought[];
  /** What changed on the site, newest first. Optional. */
  changelog?: ChangeEntry[];
  /** The Hero Wall, in its own order. Optional. */
  heroes?: Hero[];
  /** Projects, as case studies. Optional: older caches and the seed have none. */
  projects?: Project[];
}

export type Entry = Song | Mix | Album | Band | NewsPost;
/** Entries with audio and artwork: songs, mixes and albums. */
export type Playable = Song | Mix | Album;
