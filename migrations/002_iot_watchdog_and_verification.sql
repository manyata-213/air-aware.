-- Migration 002: IoT Watchdog Alerts, Eco-Leaderboard Verification Queue, Security Audit Log, and Dust Optical Scans

CREATE TABLE IF NOT EXISTS eco_submissions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  user_name TEXT NOT NULL,
  activity_type TEXT NOT NULL CHECK (activity_type IN ('bike_commute', 'tree_planting', 'solar_audit', 'filter_maintenance', 'transit_week')),
  title TEXT NOT NULL,
  notes TEXT NOT NULL,
  points_requested INTEGER NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'approved', 'rejected')) DEFAULT 'pending',
  reviewed_by TEXT,
  reviewed_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS watchdog_events (
  id TEXT PRIMARY KEY,
  station_id TEXT NOT NULL,
  station_name TEXT NOT NULL,
  event_type TEXT NOT NULL CHECK (event_type IN ('offline_detected', 'maintenance_flagged', 'restored')),
  minutes_since_last_push REAL NOT NULL,
  resolved INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  resolved_at TEXT
);

CREATE TABLE IF NOT EXISTS security_audit_logs (
  id TEXT PRIMARY KEY,
  device_id TEXT NOT NULL,
  outcome TEXT NOT NULL CHECK (outcome IN ('accepted', 'rejected_signature', 'rejected_replay', 'rejected_schema')),
  reason TEXT NOT NULL,
  source_ip TEXT NOT NULL DEFAULT '127.0.0.1',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS dust_scans (
  id TEXT PRIMARY KEY,
  station_id TEXT,
  sample_label TEXT NOT NULL,
  particulate_density_pct REAL NOT NULL,
  estimated_pm10_ugm3 REAL NOT NULL,
  dominant_class TEXT NOT NULL,
  filter_health_status TEXT NOT NULL CHECK (filter_health_status IN ('clean', 'moderate_load', 'replace_soon')),
  image_url TEXT,
  is_simulated INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS admin_credentials (
  id TEXT PRIMARY KEY,
  password_hash TEXT NOT NULL,
  claimed_at TEXT NOT NULL
);
