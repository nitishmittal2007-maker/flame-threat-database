-- The Flame Threat Database: PostgreSQL schema
CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  name          TEXT NOT NULL,
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL DEFAULT 'analyst' CHECK (role IN ('analyst', 'administrator')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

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
  created_by          INT REFERENCES users(id) ON DELETE SET NULL,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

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
