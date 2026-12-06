# themichaelwarren.com — v2

(the) Michael Warren Archives: songs, mixes, bands and news, in English and Japanese, with an audio player that keeps playing while you browse.

The old Jekyll site lives on `gh-pages` and still serves themichaelwarren.com. This branch (`v2`) is the rebuild, meant for **new.themichaelwarren.com**.

## Run it

```sh
npm install
npm run dev          # http://localhost:5173
npm run build        # type-check + build to dist/
```

## How it's put together

- **Vite + React + TypeScript**, the same stack as `advantage-lucy` and `camp`. It will deploy to Cloudflare Pages.
- **Routes** are `/en/...` and `/ja/...`. Old Jekyll URLs (`/songs/2023-02-07-oddball-rising`, `/mixes/x.html`, `/articles`) redirect to the new ones.
- **Player** (`src/player/`): one `<audio>` element sits above the router, so playback survives navigation. It has a queue, and clicking a mix tracklist timestamp jumps to that track. The bar shows which track of a mix is playing. Lock-screen controls go through the Media Session API. The queue and position are saved in localStorage.
- **Archive records**: every entry has an accession number (`SONG-010`, `MIX-027`, `NEWS-007`…), a release date, and *filed* / *updated* timestamps in JST. For migrated entries those timestamps come from git history.
- **Navigation**: a collapsible catalogue tree (shelf → year → entry), breadcrumbs, previous/next links, and an Index with a sortable Catalogue, Tags and Years.
- **Search**: press `/` or ⌘K. It searches titles, descriptions, lyrics, notes, news and every tracklist row, and ignores accents and full-width/half-width differences.
- **Content** currently comes from `src/data/seed.json`. `npm run migrate` regenerates it from the `gh-pages` branch. Japanese fields (`title_ja`, `notes_ja`, …) fall back to English and show an "English only" marker.

## Roadmap

1. ~~Shell, design, player, search, migration~~ (done)
2. **Content backend**: a Google Sheet with tabs `songs`, `mixes`, `tracks`, `news`, `bands` and `reads`, whose columns match `src/content/types.ts`. It's read through `/api/content`, a Pages Function using lucy's service-account code with an edge cache. Turn it on with `VITE_LIVE_CONTENT=1`.
3. **Admin** (`/admin`, Google sign-in, admin allow-list), with forms for news, songs and mixes. Audio and artwork upload to R2. A mix's tracklist can be pasted as a block of text and parsed. `added` and `updated` are stamped automatically.
4. **Media move**: copy the audio and images from the old site and Dropbox into R2 (`media.themichaelwarren.com`). This must happen before the cutover, because the seed points at the old site's `/assets/`.
5. **Deploy**: a Cloudflare Pages project with `v2` as its production branch, served at new.themichaelwarren.com. When it's ready, point the apex domain at it.
6. Optional: email-to-news, like lucy's blog-ingest worker.
