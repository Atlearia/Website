CREATE TABLE IF NOT EXISTS users (
  id            UUID PRIMARY KEY,
  ip_hash       TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_seen     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_users_ip_hash ON users (ip_hash);

CREATE TABLE IF NOT EXISTS attempts (
  id            BIGSERIAL PRIMARY KEY,
  user_id       UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  problem_type  TEXT NOT NULL,
  difficulty    INT NOT NULL,
  time_ms       INT NOT NULL,
  correct       BOOLEAN NOT NULL,
  client_ts     TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_attempts_user_created
  ON attempts (user_id, created_at);

CREATE INDEX IF NOT EXISTS idx_attempts_user_type
  ON attempts (user_id, problem_type);

CREATE TABLE IF NOT EXISTS sessions (
  id            BIGSERIAL PRIMARY KEY,
  user_id       UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  ip_hash       TEXT,
  started_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  ended_at      TIMESTAMPTZ,
  attempts      INT NOT NULL DEFAULT 0,
  correct       INT NOT NULL DEFAULT 0,
  total_time_ms BIGINT NOT NULL DEFAULT 0
);

-- Per-session write capability. Existing numeric IDs remain internal.
ALTER TABLE sessions ADD COLUMN IF NOT EXISTS write_token UUID;
CREATE UNIQUE INDEX IF NOT EXISTS idx_sessions_token ON sessions (write_token);
CREATE INDEX IF NOT EXISTS idx_sessions_ip_hash ON sessions (ip_hash);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions (user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_started ON sessions (started_at);

CREATE TABLE IF NOT EXISTS guestbook (
  id          BIGSERIAL PRIMARY KEY,
  name        TEXT DEFAULT 'Anonymous',
  email       TEXT,
  message     TEXT NOT NULL,
  ip_hash     TEXT,
  user_agent  TEXT,
  referer     TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_guestbook_created ON guestbook (created_at);

CREATE TABLE IF NOT EXISTS visitor_log (
  id            BIGSERIAL PRIMARY KEY,
  ip_hash       TEXT,
  gpu_renderer  TEXT,
  gpu_vendor    TEXT,
  device_memory REAL,
  core_count    INT,
  device_type   TEXT,
  screen_width  INT,
  screen_height INT,
  pixel_ratio   REAL,
  color_depth   INT,
  connection    TEXT,
  user_agent    TEXT,
  referer       TEXT,
  city          TEXT,
  region        TEXT,
  country       TEXT,
  country_code  TEXT,
  timezone      TEXT,
  isp           TEXT,
  webgl_version INT,
  battery_level REAL,
  battery_charging BOOLEAN,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_visitor_log_ip_hash ON visitor_log (ip_hash);
CREATE INDEX IF NOT EXISTS idx_visitor_log_created ON visitor_log (created_at);

-- The server migrates and connects as the table owner. No browser role should
-- ever access these tables directly through a hosted database's Data API.
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE guestbook ENABLE ROW LEVEL SECURITY;
ALTER TABLE visitor_log ENABLE ROW LEVEL SECURITY;
