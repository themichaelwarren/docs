-- Play counts keyed by things that don't get renumbered: the entry's kind and slug (its address),
-- and a track's name ("Artist – Title") instead of its position. title keeps the entry's name as it
-- was, so the history stays readable if an entry is renamed or removed. track '' is the whole entry.
CREATE TABLE IF NOT EXISTS listens (
  kind TEXT NOT NULL,
  slug TEXT NOT NULL,
  track TEXT NOT NULL DEFAULT '',
  day TEXT NOT NULL,
  n INTEGER NOT NULL DEFAULT 0,
  title TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (kind, slug, track, day)
);
CREATE INDEX IF NOT EXISTS listens_day ON listens (day);
