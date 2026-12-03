-- The Flame Threat Database: PostgreSQL schema
CREATE TABLE IF NOT EXISTS users (
  id               SERIAL PRIMARY KEY,
  name             TEXT NOT NULL,
  email            TEXT NOT NULL UNIQUE,
  password_hash    TEXT NOT NULL,
  role             TEXT NOT NULL DEFAULT 'analyst' CHECK (role IN ('analyst', 'administrator')),
  google_sub       TEXT UNIQUE,
  avatar_url       TEXT,
  google_linked_at TIMESTAMPTZ,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Safe migration for existing databases
ALTER TABLE users ADD COLUMN IF NOT EXISTS google_sub TEXT UNIQUE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_url TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS google_linked_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS villains (
  id                  SERIAL PRIMARY KEY,
  name                TEXT NOT NULL,
  aliases             TEXT[] NOT NULL DEFAULT '{}',
  abilities           TEXT[] NOT NULL DEFAULT '{}',
  affiliations        TEXT[] NOT NULL DEFAULT '{}',
  last_known_location TEXT,
  status              TEXT NOT NULL DEFAULT 'Unknown' CHECK (status IN ('Active', 'Captured', 'Missing', 'Unknown')),
  threat_level        TEXT NOT NULL DEFAULT 'Low' CHECK (threat_level IN ('Low', 'Medium', 'High', 'Critical')),
  threat_reason       TEXT,
  image_url           TEXT,
  created_by          INT REFERENCES users(id) ON DELETE SET NULL,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE villains ADD COLUMN IF NOT EXISTS image_url TEXT;
ALTER TABLE villains ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION;
ALTER TABLE villains ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION;
ALTER TABLE villains ADD COLUMN IF NOT EXISTS location_accuracy VARCHAR(20);
ALTER TABLE villains ADD COLUMN IF NOT EXISTS location_source VARCHAR(30);

-- Every classification change is kept, so a profile has a full history
CREATE TABLE IF NOT EXISTS threat_history (
  id         SERIAL PRIMARY KEY,
  villain_id INT NOT NULL REFERENCES villains(id) ON DELETE CASCADE,
  level      TEXT NOT NULL CHECK (level IN ('Low', 'Medium', 'High', 'Critical')),
  reason     TEXT NOT NULL,
  changed_by INT REFERENCES users(id) ON DELETE SET NULL,
  changed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Sightings and eyewitness accounts recorded against a villain
CREATE TABLE IF NOT EXISTS reports (
  id          SERIAL PRIMARY KEY,
  villain_id  INT NOT NULL REFERENCES villains(id) ON DELETE CASCADE,
  type        TEXT NOT NULL CHECK (type IN ('Sighting', 'Eyewitness')),
  description TEXT NOT NULL,
  location    TEXT,
  reported_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by  INT REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS incidents (
  id          SERIAL PRIMARY KEY,
  title       TEXT NOT NULL,
  description TEXT,
  location    TEXT,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by  INT REFERENCES users(id) ON DELETE SET NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Link table: which villains were involved in which incident
CREATE TABLE IF NOT EXISTS villain_incidents (
  villain_id  INT NOT NULL REFERENCES villains(id) ON DELETE CASCADE,
  incident_id INT NOT NULL REFERENCES incidents(id) ON DELETE CASCADE,
  PRIMARY KEY (villain_id, incident_id)
);

CREATE INDEX IF NOT EXISTS idx_villains_threat ON villains(threat_level);
CREATE INDEX IF NOT EXISTS idx_reports_villain ON reports(villain_id);

-- Geographical columns for incidents & reports (safe to run on existing databases)
ALTER TABLE incidents ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION;
ALTER TABLE incidents ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION;
ALTER TABLE incidents ADD COLUMN IF NOT EXISTS location_accuracy VARCHAR(20);
ALTER TABLE incidents ADD COLUMN IF NOT EXISTS location_source VARCHAR(30);

ALTER TABLE reports ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION;
ALTER TABLE reports ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION;
ALTER TABLE reports ADD COLUMN IF NOT EXISTS location_accuracy VARCHAR(20);
ALTER TABLE reports ADD COLUMN IF NOT EXISTS location_source VARCHAR(30);

-- Idempotent coordinate & metadata constraints
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['villains', 'incidents', 'reports'] LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = tbl || '_coords_pair_chk') THEN
      EXECUTE format('ALTER TABLE %I ADD CONSTRAINT %I CHECK ((latitude IS NULL) = (longitude IS NULL))', tbl, tbl || '_coords_pair_chk');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = tbl || '_lat_range_chk') THEN
      EXECUTE format('ALTER TABLE %I ADD CONSTRAINT %I CHECK (latitude IS NULL OR (latitude >= -90 AND latitude <= 90))', tbl, tbl || '_lat_range_chk');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = tbl || '_lng_range_chk') THEN
      EXECUTE format('ALTER TABLE %I ADD CONSTRAINT %I CHECK (longitude IS NULL OR (longitude >= -180 AND longitude <= 180))', tbl, tbl || '_lng_range_chk');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = tbl || '_loc_accuracy_chk') THEN
      EXECUTE format('ALTER TABLE %I ADD CONSTRAINT %I CHECK (location_accuracy IS NULL OR location_accuracy IN (''exact'', ''approximate'', ''area''))', tbl, tbl || '_loc_accuracy_chk');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = tbl || '_loc_source_chk') THEN
      EXECUTE format('ALTER TABLE %I ADD CONSTRAINT %I CHECK (location_source IS NULL OR location_source IN (''manual'', ''map_picker'', ''auto_geocode''))', tbl, tbl || '_loc_source_chk');
    END IF;
  END LOOP;
END $$;

CREATE INDEX IF NOT EXISTS idx_villains_coords ON villains(latitude, longitude) WHERE latitude IS NOT NULL AND longitude IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_incidents_coords ON incidents(latitude, longitude) WHERE latitude IS NOT NULL AND longitude IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_reports_coords ON reports(latitude, longitude) WHERE latitude IS NOT NULL AND longitude IS NOT NULL;
