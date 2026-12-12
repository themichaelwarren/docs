-- Where listens came from: country and region only, per day. Not tied to what was played or to anyone.
CREATE TABLE IF NOT EXISTS places (
  day TEXT NOT NULL,
  country TEXT NOT NULL, -- two-letter code
  region TEXT NOT NULL DEFAULT '', -- prefecture or state, as Cloudflare names it
  n INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, country, region)
);
