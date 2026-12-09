-- Play counts: one row per entry (and track inside a mix or album) per day.
-- track 0 is the whole entry; n is the number of listens counted that day.
CREATE TABLE IF NOT EXISTS plays (
  id TEXT NOT NULL,
  track INTEGER NOT NULL DEFAULT 0,
  day TEXT NOT NULL,
  n INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (id, track, day)
);
CREATE INDEX IF NOT EXISTS plays_day ON plays (day);
