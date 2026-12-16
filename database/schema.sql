-- ORBITAL ARC — Live Mission Control & Automated Launch Intelligence
-- Portable PostgreSQL / SQLite-compatible Relational Schema

CREATE TABLE IF NOT EXISTS launches (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  mission_name TEXT,
  rocket_name TEXT NOT NULL,
  provider_name TEXT NOT NULL,
  provider_abbrev TEXT,
  pad_name TEXT,
  location_name TEXT,
  latitude REAL,
  longitude REAL,
  net_utc TEXT NOT NULL,
  window_start_utc TEXT,
  window_end_utc TEXT,
  raw_status_name TEXT NOT NULL,
  raw_status_abbrev TEXT NOT NULL,
  unified_status TEXT NOT NULL CHECK (
    unified_status IN (
      'UPCOMING',
      'COUNTDOWN ACTIVE',
      'SCHEDULED',
      'DELAYED',
      'POSTPONED',
      'SCRUBBED',
      'LAUNCHED',
      'COMPLETED',
      'FAILED',
      'STATUS UNKNOWN'
    )
  ),
  orbit_name TEXT,
  orbit_abbrev TEXT,
  probability_pct INTEGER,
  livestream_url TEXT,
  livestream_publisher TEXT,
  source_url TEXT,
  source_name TEXT NOT NULL DEFAULT 'Launch Library 2 (TheSpaceDevs)',
  is_historical INTEGER NOT NULL DEFAULT 0,
  last_verified_utc TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_launches_net ON launches (net_utc);
CREATE INDEX IF NOT EXISTS idx_launches_status ON launches (unified_status);
CREATE INDEX IF NOT EXISTS idx_launches_historical ON launches (is_historical);

CREATE TABLE IF NOT EXISTS mission_events (
  id TEXT PRIMARY KEY,
  launch_id TEXT NOT NULL REFERENCES launches(id) ON DELETE CASCADE,
  mission_name TEXT NOT NULL,
  event_type TEXT NOT NULL CHECK (
    event_type IN (
      'NEW_MISSION',
      'SCHEDULE_CHANGE',
      'STATUS_CHANGE',
      'DELAY_ALERT',
      'LAUNCH_CONFIRMED',
      'MISSION_COMPLETED',
      'SYNC_VERIFIED'
    )
  ),
  summary TEXT NOT NULL,
  previous_value TEXT,
  new_value TEXT,
  source_name TEXT NOT NULL,
  occurred_at_utc TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_events_occurred ON mission_events (occurred_at_utc DESC);

CREATE TABLE IF NOT EXISTS api_sync_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  service_name TEXT NOT NULL,
  endpoint TEXT NOT NULL,
  mode TEXT NOT NULL CHECK (mode IN ('LIVE', 'CACHED', 'PRESERVED_FALLBACK', 'UNAVAILABLE')),
  http_status INTEGER,
  latency_ms INTEGER,
  records_count INTEGER DEFAULT 0,
  error_message TEXT,
  checked_at_utc TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS alert_preferences (
  profile_id TEXT PRIMARY KEY DEFAULT 'default',
  schedule_changes INTEGER NOT NULL DEFAULT 1,
  delays_and_scrubs INTEGER NOT NULL DEFAULT 1,
  countdown_milestones INTEGER NOT NULL DEFAULT 1,
  new_missions INTEGER NOT NULL DEFAULT 1,
  launch_confirmations INTEGER NOT NULL DEFAULT 1,
  sound_enabled INTEGER NOT NULL DEFAULT 0,
  browser_notifications INTEGER NOT NULL DEFAULT 0,
  updated_at_utc TEXT NOT NULL
);
