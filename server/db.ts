import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { calculateAqiFromPm25 } from '../src/utils/environmental.ts';
import { hashPassword } from './security.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const MIGRATIONS_DIR = path.resolve(process.cwd(), 'migrations');

export function openDatabase(): DatabaseSync {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const dbPath = path.join(DATA_DIR, 'airaware.db');
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  runMigrations(db);
  seedInitialData(db);
  return db;
}

function runMigrations(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version TEXT PRIMARY KEY,
      applied_at TEXT NOT NULL
    );
  `);

  if (!fs.existsSync(MIGRATIONS_DIR)) return;
  const files = fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  const checkStmt = db.prepare('SELECT version FROM schema_migrations WHERE version = ?');
  const insertStmt = db.prepare(
    'INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)'
  );

  for (const file of files) {
    const existing = checkStmt.get(file);
    if (!existing) {
      const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8');
      db.exec(sql);
      insertStmt.run(file, new Date().toISOString());
    }
  }
}

function seedInitialData(db: DatabaseSync): void {
  const stationCountRow = db.prepare('SELECT COUNT(*) as cnt FROM stations').get() as {
    cnt: number;
  };
  if (stationCountRow.cnt > 0) return;

  const now = Date.now();
  const isoNow = new Date(now).toISOString();
  const stale22Min = new Date(now - 22 * 60 * 1000).toISOString();

  const seedStations = [
    {
      id: 'iot-mission-01',
      name: 'Mission Valencia Node',
      neighborhood: 'Mission District',
      stationType: 'community_iot',
      environment: 'outdoor',
      latitude: 37.7599,
      longitude: -122.4148,
      hardwareModel: 'ESP32-S3 + Sensirion SPS30',
      status: 'online',
      maintenanceNeeded: 0,
      lastSeenAt: isoNow,
      pm25: 16.4,
      pm10: 27.2,
      no2: 21.4,
      o3: 33.8,
      co2: 438,
      vocPpb: 148,
      temperatureC: 18.9,
      humidityPct: 57.0,
    },
    {
      id: 'iot-mission-indoor-01',
      name: 'Mission Community Lab (Indoor)',
      neighborhood: 'Mission District',
      stationType: 'community_iot',
      environment: 'indoor',
      latitude: 37.7601,
      longitude: -122.4145,
      hardwareModel: 'ESP32-S3 + SCD41 + SGP41',
      status: 'online',
      maintenanceNeeded: 0,
      lastSeenAt: isoNow,
      pm25: 6.8,
      pm10: 11.4,
      no2: 9.2,
      o3: 14.0,
      co2: 615,
      vocPpb: 192,
      temperatureC: 21.6,
      humidityPct: 46.5,
    },
    {
      id: 'iot-soma-02',
      name: 'SoMa 6th St Arterial Node',
      neighborhood: 'SoMa Industrial',
      stationType: 'community_iot',
      environment: 'outdoor',
      latitude: 37.7785,
      longitude: -122.4056,
      hardwareModel: 'ESP32-S3 + PMS5003',
      status: 'online',
      maintenanceNeeded: 0,
      lastSeenAt: isoNow,
      pm25: 28.6,
      pm10: 44.8,
      no2: 38.2,
      o3: 41.5,
      co2: 468,
      vocPpb: 245,
      temperatureC: 19.4,
      humidityPct: 52.0,
    },
    {
      id: 'iot-bayview-03',
      name: 'Bayview 3rd St Freight Node',
      neighborhood: 'Bayview Corridor',
      stationType: 'community_iot',
      environment: 'outdoor',
      latitude: 37.7305,
      longitude: -122.3886,
      hardwareModel: 'ESP32-S3 + PMS5003',
      status: 'online',
      maintenanceNeeded: 0,
      lastSeenAt: isoNow,
      pm25: 38.2,
      pm10: 59.4,
      no2: 44.0,
      o3: 46.2,
      co2: 482,
      vocPpb: 290,
      temperatureC: 20.1,
      humidityPct: 49.5,
    },
    {
      id: 'iot-dogpatch-04',
      name: 'Dogpatch Pier 70 Edge Node',
      neighborhood: 'Dogpatch Waterfront',
      stationType: 'community_iot',
      environment: 'outdoor',
      latitude: 37.7576,
      longitude: -122.3881,
      hardwareModel: 'ESP32-C6 + PMS7003',
      status: 'online',
      maintenanceNeeded: 0,
      lastSeenAt: stale22Min,
      pm25: 19.1,
      pm10: 30.5,
      no2: 24.0,
      o3: 35.1,
      co2: 425,
      vocPpb: 155,
      temperatureC: 17.8,
      humidityPct: 63.0,
    },
    {
      id: 'epa-ggp-01',
      name: 'Golden Gate Reference Station',
      neighborhood: 'Richmond District',
      stationType: 'official_epa',
      environment: 'outdoor',
      latitude: 37.7694,
      longitude: -122.4862,
      hardwareModel: 'MetOne BAM-1020 Reference',
      status: 'online',
      maintenanceNeeded: 0,
      lastSeenAt: isoNow,
      pm25: 8.2,
      pm10: 15.1,
      no2: 11.3,
      o3: 31.0,
      co2: 414,
      vocPpb: 84,
      temperatureC: 15.9,
      humidityPct: 71.0,
    },
    {
      id: 'epa-fidi-02',
      name: 'Downtown Embarcadero EPA Station',
      neighborhood: 'Financial District',
      stationType: 'official_epa',
      environment: 'outdoor',
      latitude: 37.7946,
      longitude: -122.3999,
      hardwareModel: 'Teledyne T640 Reference',
      status: 'online',
      maintenanceNeeded: 0,
      lastSeenAt: isoNow,
      pm25: 14.8,
      pm10: 25.0,
      no2: 22.1,
      o3: 34.4,
      co2: 432,
      vocPpb: 138,
      temperatureC: 18.2,
      humidityPct: 58.0,
    },
  ];

  const insertStation = db.prepare(`
    INSERT INTO stations (
      id, name, neighborhood, station_type, environment, latitude, longitude,
      hardware_model, status, maintenance_needed, last_seen_at,
      pm25, pm10, no2, o3, co2, voc_ppb, temperature_c, humidity_pct, aqi
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const s of seedStations) {
    insertStation.run(
      s.id,
      s.name,
      s.neighborhood,
      s.stationType,
      s.environment,
      s.latitude,
      s.longitude,
      s.hardwareModel,
      s.status,
      s.maintenanceNeeded,
      s.lastSeenAt,
      s.pm25,
      s.pm10,
      s.no2,
      s.o3,
      s.co2,
      s.vocPpb,
      s.temperatureC,
      s.humidityPct,
      calculateAqiFromPm25(s.pm25)
    );
  }

  // Seed 7 days (168 hourly points) for primary outdoor stations with Tuesday morning spike pattern
  const insertReading = db.prepare(`
    INSERT INTO sensor_readings (
      station_id, recorded_at, pm25, pm10, no2, o3, co2, voc_ppb,
      temperature_c, humidity_pct, aqi, is_simulated, signature_verified
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1)
  `);

  db.exec('BEGIN');
  try {
    for (const s of seedStations) {
      for (let h = 167; h >= 0; h--) {
        const ts = new Date(now - h * 3600 * 1000);
        const hour = ts.getUTCHours();
        const dayOfWeek = ts.getUTCDay(); // 2 = Tuesday

        // Diurnal rush hour curve + Tuesday morning delivery/traffic spike
        const rushWave = Math.sin(((hour - 6) / 24) * Math.PI * 2) * 3.2;
        const tueMorningSpike =
          dayOfWeek === 2 && hour >= 7 && hour <= 10 && s.environment === 'outdoor'
            ? s.pm25 * 0.72 + 9.5
            : 0;
        const microNoise = Math.sin(h * 1.7 + s.latitude * 100) * 1.8;

        const pm25Val = Math.max(2.5, Math.round((s.pm25 + rushWave + tueMorningSpike + microNoise) * 10) / 10);
        const pm10Val = Math.round(pm25Val * 1.62 * 10) / 10;
        const no2Val = Math.max(4, Math.round((s.no2 + rushWave * 1.2 + (tueMorningSpike > 0 ? 11 : 0)) * 10) / 10);
        const o3Val = Math.max(10, Math.round((s.o3 + Math.cos(hour / 4) * 5) * 10) / 10);
        const co2Val = Math.round(s.co2 + (s.environment === 'indoor' ? Math.sin(h / 3) * 65 : rushWave * 4));
        const vocVal = Math.round(s.vocPpb + Math.sin(h / 2) * 18);
        const tempVal = Math.round((s.temperatureC + Math.sin((hour - 9) / 3.8) * 2.4) * 10) / 10;
        const humVal = Math.max(25, Math.min(92, Math.round((s.humidityPct - Math.sin((hour - 9) / 3.8) * 6) * 10) / 10));

        insertReading.run(
          s.id,
          ts.toISOString(),
          pm25Val,
          pm10Val,
          no2Val,
          o3Val,
          co2Val,
          vocVal,
          tempVal,
          humVal,
          calculateAqiFromPm25(pm25Val)
        );
      }
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  // Seed community contributors & sample citizen/researcher accounts
  const insertUser = db.prepare(`
    INSERT INTO users (id, name, email, password_hash, role, neighborhood, eco_points, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const demoPass = hashPassword('AirAware2026!');
  const seedUsers = [
    ['usr-maya', 'Maya Lin', 'maya@airaware.org', demoPass, 'citizen', 'Mission District', 420],
    ['usr-elena', 'Dr. Elena Vance', 'elena@airaware.org', demoPass, 'researcher', 'Richmond District', 310],
    ['usr-marcus', 'Marcus Chen', 'marcus@airaware.org', demoPass, 'citizen', 'SoMa Industrial', 275],
    ['usr-priya', 'Priya Nair', 'priya@airaware.org', demoPass, 'citizen', 'Bayview Corridor', 190],
  ];
  for (const u of seedUsers) {
    insertUser.run(u[0], u[1], u[2], u[3], u[4], u[5], u[6], isoNow);
  }

  // Seed pollution reports with generated image paths
  const insertReport = db.prepare(`
    INSERT INTO pollution_reports (
      id, reporter_id, reporter_name, title, category, severity, description,
      neighborhood, latitude, longitude, image_url, measured_pm25, status, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertReport.run(
    'rep-1001',
    'usr-marcus',
    'Marcus Chen',
    'Idling Diesel Freight Queue on 6th St',
    'vehicle_exhaust',
    'high',
    'Multiple heavy-duty cargo trucks idling along the 6th St arterial corridor for 35+ minutes during morning delivery window.',
    'SoMa Industrial',
    37.7782,
    -122.4061,
    '/src/assets/images/evidence_traffic_smog_1797067810406.jpg',
    41.8,
    'dispatched',
    new Date(now - 3 * 3600 * 1000).toISOString()
  );
  insertReport.run(
    'rep-1002',
    'usr-priya',
    'Priya Nair',
    'Unmitigated Excavation Dust Plume Near Elementary Block',
    'construction_dust',
    'critical',
    'Dry trenching and earthmoving without water misting suppression causing visible PM10 plume drifting into adjacent residential balconies.',
    'Bayview Corridor',
    37.7312,
    -122.3894,
    '/src/assets/images/evidence_construction_dust_1797067810711.jpg',
    56.4,
    'under_review',
    new Date(now - 6 * 3600 * 1000).toISOString()
  );

  // Seed Eco submissions (pending for Admin Verification Queue + approved)
  const insertEco = db.prepare(`
    INSERT INTO eco_submissions (
      id, user_id, user_name, activity_type, title, notes, points_requested,
      status, reviewed_by, reviewed_at, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertEco.run(
    'eco-2001',
    'usr-maya',
    'Maya Lin',
    'bike_commute',
    '5-Day Zero-Emission Bike Commute Log',
    'Replaced 62 km of solo car commuting along Valencia corridor; verified via transit pass freeze.',
    75,
    'pending',
    null,
    null,
    new Date(now - 2 * 3600 * 1000).toISOString()
  );
  insertEco.run(
    'eco-2002',
    'usr-priya',
    'Priya Nair',
    'filter_maintenance',
    'Community Classroom Corsi-Rosenthal Box Build',
    'Assembled and deployed 2 MERV-13 DIY air filtration units for Bayview Youth Center.',
    120,
    'pending',
    null,
    null,
    new Date(now - 4 * 3600 * 1000).toISOString()
  );
  insertEco.run(
    'eco-2003',
    'usr-marcus',
    'Marcus Chen',
    'tree_planting',
    'SoMa Street Canopy Stewardship Planting',
    'Planted 4 drought-tolerant particulate-trapping street trees with Public Works permit #PW-882.',
    150,
    'approved',
    'System Reviewer',
    new Date(now - 24 * 3600 * 1000).toISOString(),
    new Date(now - 26 * 3600 * 1000).toISOString()
  );

  // Seed Dust optical scan
  const insertDust = db.prepare(`
    INSERT INTO dust_scans (
      id, station_id, sample_label, particulate_density_pct, estimated_pm10_ugm3,
      dominant_class, filter_health_status, image_url, is_simulated, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertDust.run(
    'scan-3001',
    'iot-mission-indoor-01',
    'SAMP-04 HEPA Pre-Filter Intake (14-Day Exposure)',
    46.8,
    38.4,
    'Urban Soot & Mineral Road Dust (2.5–10 µm)',
    'moderate_load',
    '/src/assets/images/dust_filter_membrane_1797067809574.jpg',
    1,
    new Date(now - 5 * 3600 * 1000).toISOString()
  );

  // Seed initial security audit log
  const insertAudit = db.prepare(`
    INSERT INTO security_audit_logs (id, device_id, outcome, reason, source_ip, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  insertAudit.run(
    'sec-4001',
    'iot-mission-01',
    'accepted',
    'HMAC-SHA256 signature and replay window verified.',
    '10.42.0.18',
    new Date(now - 90 * 1000).toISOString()
  );
  insertAudit.run(
    'sec-4002',
    'unknown-rogue-node',
    'rejected_signature',
    'HMAC-SHA256 digest verification failed — payload tampered or untrusted secret.',
    '198.51.100.77',
    new Date(now - 18 * 60 * 1000).toISOString()
  );
}
