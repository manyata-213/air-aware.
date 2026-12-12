-- Migration 001: Initial AirAware Core Schema (SQLite / PostgreSQL compatible)
-- Tracks applied migrations, users, hyperlocal/official stations, sensor readings, and pollution reports.

CREATE TABLE IF NOT EXISTS schema_migrations (
  version TEXT PRIMARY KEY,
  applied_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('citizen', 'researcher', 'admin')),
  neighborhood TEXT NOT NULL DEFAULT 'Mission District',
  eco_points INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS stations (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  neighborhood TEXT NOT NULL,
  station_type TEXT NOT NULL CHECK (station_type IN ('community_iot', 'official_epa')),
  environment TEXT NOT NULL CHECK (environment IN ('outdoor', 'indoor')) DEFAULT 'outdoor',
  latitude REAL NOT NULL,
  longitude REAL NOT NULL,
  hardware_model TEXT NOT NULL DEFAULT 'ESP32-S3 + PMS5003',
  status TEXT NOT NULL CHECK (status IN ('online', 'offline', 'maintenance')) DEFAULT 'online',
  maintenance_needed INTEGER NOT NULL DEFAULT 0,
  last_seen_at TEXT NOT NULL,
  pm25 REAL NOT NULL DEFAULT 12.0,
  pm10 REAL NOT NULL DEFAULT 20.0,
  no2 REAL NOT NULL DEFAULT 18.0,
  o3 REAL NOT NULL DEFAULT 34.0,
  co2 REAL NOT NULL DEFAULT 420.0,
  voc_ppb REAL NOT NULL DEFAULT 140.0,
  temperature_c REAL NOT NULL DEFAULT 19.5,
  humidity_pct REAL NOT NULL DEFAULT 54.0,
  aqi INTEGER NOT NULL DEFAULT 50
);

CREATE TABLE IF NOT EXISTS sensor_readings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  station_id TEXT NOT NULL,
  recorded_at TEXT NOT NULL,
  pm25 REAL NOT NULL,
  pm10 REAL NOT NULL,
  no2 REAL NOT NULL,
  o3 REAL NOT NULL,
  co2 REAL NOT NULL,
  voc_ppb REAL NOT NULL,
  temperature_c REAL NOT NULL,
  humidity_pct REAL NOT NULL,
  aqi INTEGER NOT NULL,
  is_simulated INTEGER NOT NULL DEFAULT 1,
  signature_verified INTEGER NOT NULL DEFAULT 1,
  FOREIGN KEY (station_id) REFERENCES stations(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_readings_station_time ON sensor_readings(station_id, recorded_at DESC);

CREATE TABLE IF NOT EXISTS pollution_reports (
  id TEXT PRIMARY KEY,
  reporter_id TEXT,
  reporter_name TEXT NOT NULL,
  title TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('vehicle_exhaust', 'construction_dust', 'industrial_plume', 'open_burning', 'chemical_odor')),
  severity TEXT NOT NULL CHECK (severity IN ('low', 'moderate', 'high', 'critical')),
  description TEXT NOT NULL,
  neighborhood TEXT NOT NULL,
  latitude REAL NOT NULL,
  longitude REAL NOT NULL,
  image_url TEXT,
  measured_pm25 REAL,
  status TEXT NOT NULL CHECK (status IN ('submitted', 'under_review', 'dispatched', 'resolved')) DEFAULT 'submitted',
  created_at TEXT NOT NULL
);
