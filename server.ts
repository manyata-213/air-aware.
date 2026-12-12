import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { WebSocket, WebSocketServer } from 'ws';
import {
  calculateAqiFromPm25,
  compute7DayRollingAndAnomalies,
  searchNeighborhoodOrStation,
} from './src/utils/environmental.ts';
import type {
  DustScan,
  EcoSubmission,
  LeaderboardEntry,
  PollutionReport,
  SecurityAuditLog,
  Station,
  UserRole,
  WatchdogEvent,
} from './src/types/airaware.ts';
import { openDatabase } from './server/db.ts';
import {
  computeHmacSignature,
  createSessionToken,
  evaluateWatchdogStatus,
  hashPassword,
  verifyHmacSignature,
  verifyPassword,
  verifySessionToken,
  type SessionPayload,
} from './server/security.ts';

dotenv.config();

const PORT = Number(process.env.PORT ?? 3000);
const USE_SIMULATED_DATA = process.env.USE_SIMULATED_DATA !== 'false';
const IOT_HMAC_SECRET = process.env.IOT_HMAC_SECRET?.trim() || 'airaware-dev-esp32-hmac-key';
const SESSION_SECRET =
  process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

const db = openDatabase();

interface RequestWithRawBody extends express.Request {
  rawBody?: string;
  authUser?: SessionPayload;
}

function mapStationRow(row: Record<string, unknown>): Station {
  return {
    id: String(row.id),
    name: String(row.name),
    neighborhood: String(row.neighborhood),
    stationType: row.station_type as Station['stationType'],
    environment: row.environment as Station['environment'],
    latitude: Number(row.latitude),
    longitude: Number(row.longitude),
    hardwareModel: String(row.hardware_model),
    status: row.status as Station['status'],
    maintenanceNeeded: Boolean(row.maintenance_needed),
    lastSeenAt: String(row.last_seen_at),
    pm25: Number(row.pm25),
    pm10: Number(row.pm10),
    no2: Number(row.no2),
    o3: Number(row.o3),
    co2: Number(row.co2),
    vocPpb: Number(row.voc_ppb),
    temperatureC: Number(row.temperature_c),
    humidityPct: Number(row.humidity_pct),
    aqi: Number(row.aqi),
  };
}

function getAllStations(): Station[] {
  const rows = db.prepare('SELECT * FROM stations ORDER BY station_type DESC, name ASC').all() as Record<
    string,
    unknown
  >[];
  return rows.map(mapStationRow);
}

function getWatchdogEvents(): WatchdogEvent[] {
  const rows = db
    .prepare('SELECT * FROM watchdog_events ORDER BY created_at DESC LIMIT 40')
    .all() as Record<string, unknown>[];
  return rows.map((r) => ({
    id: String(r.id),
    stationId: String(r.station_id),
    stationName: String(r.station_name),
    eventType: r.event_type as WatchdogEvent['eventType'],
    minutesSinceLastPush: Number(r.minutes_since_last_push),
    resolved: Boolean(r.resolved),
    createdAt: String(r.created_at),
    resolvedAt: r.resolved_at ? String(r.resolved_at) : null,
  }));
}

function getAllReports(): PollutionReport[] {
  const rows = db
    .prepare('SELECT * FROM pollution_reports ORDER BY created_at DESC LIMIT 60')
    .all() as Record<string, unknown>[];
  return rows.map((r) => ({
    id: String(r.id),
    reporterId: r.reporter_id ? String(r.reporter_id) : null,
    reporterName: String(r.reporter_name),
    title: String(r.title),
    category: r.category as PollutionReport['category'],
    severity: r.severity as PollutionReport['severity'],
    description: String(r.description),
    neighborhood: String(r.neighborhood),
    latitude: Number(r.latitude),
    longitude: Number(r.longitude),
    imageUrl: r.image_url ? String(r.image_url) : null,
    measuredPm25: r.measured_pm25 !== null ? Number(r.measured_pm25) : null,
    status: r.status as PollutionReport['status'],
    createdAt: String(r.created_at),
  }));
}

function getAllEcoSubmissions(): EcoSubmission[] {
  const rows = db
    .prepare('SELECT * FROM eco_submissions ORDER BY created_at DESC LIMIT 80')
    .all() as Record<string, unknown>[];
  return rows.map((r) => ({
    id: String(r.id),
    userId: String(r.user_id),
    userName: String(r.user_name),
    activityType: r.activity_type as EcoSubmission['activityType'],
    title: String(r.title),
    notes: String(r.notes),
    pointsRequested: Number(r.points_requested),
    status: r.status as EcoSubmission['status'],
    reviewedBy: r.reviewed_by ? String(r.reviewed_by) : null,
    reviewedAt: r.reviewed_at ? String(r.reviewed_at) : null,
    createdAt: String(r.created_at),
  }));
}

function getLeaderboard(): LeaderboardEntry[] {
  const rows = db
    .prepare(`
      SELECT u.id, u.name, u.neighborhood, u.eco_points,
        (SELECT COUNT(*) FROM eco_submissions e WHERE e.user_id = u.id AND e.status = 'approved') as approved_count
      FROM users u
      ORDER BY u.eco_points DESC, u.name ASC
      LIMIT 25
    `)
    .all() as Record<string, unknown>[];

  return rows.map((r) => ({
    id: String(r.id),
    name: String(r.name),
    neighborhood: String(r.neighborhood),
    ecoPoints: Number(r.eco_points),
    approvedCount: Number(r.approved_count),
  }));
}

function getSecurityAuditLogs(): SecurityAuditLog[] {
  const rows = db
    .prepare('SELECT * FROM security_audit_logs ORDER BY created_at DESC LIMIT 40')
    .all() as Record<string, unknown>[];
  return rows.map((r) => ({
    id: String(r.id),
    deviceId: String(r.device_id),
    outcome: r.outcome as SecurityAuditLog['outcome'],
    reason: String(r.reason),
    sourceIp: String(r.source_ip),
    createdAt: String(r.created_at),
  }));
}

function getDustScans(): DustScan[] {
  const rows = db
    .prepare('SELECT * FROM dust_scans ORDER BY created_at DESC LIMIT 20')
    .all() as Record<string, unknown>[];
  return rows.map((r) => ({
    id: String(r.id),
    stationId: r.station_id ? String(r.station_id) : null,
    sampleLabel: String(r.sample_label),
    particulateDensityPct: Number(r.particulate_density_pct),
    estimatedPm10Ugm3: Number(r.estimated_pm10_ugm3),
    dominantClass: String(r.dominant_class),
    filterHealthStatus: r.filter_health_status as DustScan['filterHealthStatus'],
    imageUrl: r.image_url ? String(r.image_url) : null,
    isSimulated: Boolean(r.is_simulated),
    createdAt: String(r.created_at),
  }));
}

function isAdminClaimed(): { claimed: boolean; envConfigured: boolean } {
  const envPass = process.env.ADMIN_PASSCODE?.trim();
  if (envPass) {
    return { claimed: true, envConfigured: true };
  }
  const row = db.prepare('SELECT id FROM admin_credentials LIMIT 1').get();
  return { claimed: Boolean(row), envConfigured: false };
}

function verifyAdminPasswordInput(password: string): boolean {
  const envPass = process.env.ADMIN_PASSCODE?.trim();
  if (envPass) {
    const a = Buffer.from(password, 'utf8');
    const b = Buffer.from(envPass, 'utf8');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }
  const row = db
    .prepare('SELECT password_hash FROM admin_credentials LIMIT 1')
    .get() as { password_hash: string } | undefined;
  if (!row) return false;
  return verifyPassword(password, row.password_hash);
}

function authMiddleware(requiredRoles?: UserRole[]) {
  return (req: RequestWithRawBody, res: express.Response, next: express.NextFunction) => {
    const header = req.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const token = header.slice(7).trim();
    const payload = verifySessionToken(token, SESSION_SECRET);
    if (!payload) {
      res.status(401).json({ error: 'Invalid or expired session token.' });
      return;
    }
    if (requiredRoles && !requiredRoles.includes(payload.role)) {
      res.status(403).json({ error: 'Insufficient role permissions for this action.' });
      return;
    }
    req.authUser = payload;
    next();
  };
}

function optionalAuthMiddleware(
  req: RequestWithRawBody,
  _res: express.Response,
  next: express.NextFunction
) {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    const token = header.slice(7).trim();
    const payload = verifySessionToken(token, SESSION_SECRET);
    if (payload) req.authUser = payload;
  }
  next();
}

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', true);

  app.use(
    express.json({
      limit: '4mb',
      verify: (req, _res, buf) => {
        (req as RequestWithRawBody).rawBody = buf.toString('utf8');
      },
    })
  );

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  const broadcastWs = (type: string, payload: unknown) => {
    const message = JSON.stringify({ type, payload, emittedAt: new Date().toISOString() });
    for (const client of wss.clients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(message);
      }
    }
  };

  wss.on('connection', (ws) => {
    ws.send(
      JSON.stringify({
        type: 'init',
        payload: {
          stations: getAllStations(),
          watchdogEvents: getWatchdogEvents(),
          useSimulatedData: USE_SIMULATED_DATA,
        },
        emittedAt: new Date().toISOString(),
      })
    );
  });

  // Watchdog Service: checks if any IoT sensor hasn't pushed data in >= 15 minutes
  const runWatchdogPass = () => {
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const stations = getAllStations();

    for (const station of stations) {
      if (station.stationType !== 'community_iot') continue;
      const evaluation = evaluateWatchdogStatus(station.lastSeenAt, nowMs, 15);
      if (evaluation.isOffline && (station.status !== 'offline' || !station.maintenanceNeeded)) {
        db.prepare(
          `UPDATE stations SET status = 'offline', maintenance_needed = 1 WHERE id = ?`
        ).run(station.id);

        const evtId = `wd-${crypto.randomBytes(6).toString('hex')}`;
        db.prepare(
          `INSERT INTO watchdog_events (id, station_id, station_name, event_type, minutes_since_last_push, resolved, created_at)
           VALUES (?, ?, ?, 'offline_detected', ?, 0, ?)`
        ).run(evtId, station.id, station.name, evaluation.minutesSinceLastPush, nowIso);

        broadcastWs('sensor:status', {
          stationId: station.id,
          status: 'offline',
          maintenanceNeeded: true,
          minutesSinceLastPush: evaluation.minutesSinceLastPush,
        });
      }
    }
  };

  runWatchdogPass();
  setInterval(runWatchdogPass, 15000);

  // Simulated Random-Walk Sensor Telemetry Loop (when USE_SIMULATED_DATA=true)
  let simTickCount = 0;
  if (USE_SIMULATED_DATA) {
    setInterval(() => {
      simTickCount += 1;
      const nowIso = new Date().toISOString();
      const stations = getAllStations();
      const updates: Station[] = [];

      const updateStmt = db.prepare(`
        UPDATE stations SET
          pm25 = ?, pm10 = ?, no2 = ?, o3 = ?, co2 = ?, voc_ppb = ?,
          temperature_c = ?, humidity_pct = ?, aqi = ?, last_seen_at = ?
        WHERE id = ?
      `);

      const insertHistStmt = db.prepare(`
        INSERT INTO sensor_readings (
          station_id, recorded_at, pm25, pm10, no2, o3, co2, voc_ppb,
          temperature_c, humidity_pct, aqi, is_simulated, signature_verified
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1)
      `);

      for (const s of stations) {
        // Leave offline / maintenance-flagged sensors silent so Watchdog stays realistic!
        if (s.status !== 'online') continue;

        const targetBaseline =
          s.id === 'iot-bayview-03'
            ? 36.5
            : s.id === 'iot-soma-02'
              ? 27.5
              : s.id === 'iot-mission-indoor-01'
                ? 7.2
                : s.stationType === 'official_epa'
                  ? 10.8
                  : 16.5;

        // Mean-reverting Ornstein-Uhlenbeck random walk
        const meanPull = (targetBaseline - s.pm25) * 0.08;
        const stepNoise = (Math.random() - 0.5) * (s.environment === 'indoor' ? 0.6 : 1.5);
        const nextPm25 = Math.max(2.1, Math.round((s.pm25 + meanPull + stepNoise) * 10) / 10);
        const nextPm10 = Math.max(
          nextPm25 * 1.3,
          Math.round((s.pm10 + (nextPm25 - s.pm25) * 1.4 + (Math.random() - 0.5) * 1.2) * 10) / 10
        );
        const nextNo2 = Math.max(4, Math.round((s.no2 + (Math.random() - 0.5) * 1.4) * 10) / 10);
        const nextO3 = Math.max(8, Math.round((s.o3 + (Math.random() - 0.5) * 0.9) * 10) / 10);
        const nextCo2 = Math.max(
          395,
          Math.round(s.co2 + (Math.random() - 0.5) * (s.environment === 'indoor' ? 9 : 4))
        );
        const nextVoc = Math.max(55, Math.round(s.vocPpb + (Math.random() - 0.5) * 8));
        const nextTemp = Math.round((s.temperatureC + (Math.random() - 0.5) * 0.2) * 10) / 10;
        const nextHum = Math.max(
          25,
          Math.min(90, Math.round((s.humidityPct + (Math.random() - 0.5) * 0.4) * 10) / 10)
        );
        const nextAqi = calculateAqiFromPm25(nextPm25);

        updateStmt.run(
          nextPm25,
          nextPm10,
          nextNo2,
          nextO3,
          nextCo2,
          nextVoc,
          nextTemp,
          nextHum,
          nextAqi,
          nowIso,
          s.id
        );

        if (simTickCount % 15 === 0) {
          insertHistStmt.run(
            s.id,
            nowIso,
            nextPm25,
            nextPm10,
            nextNo2,
            nextO3,
            nextCo2,
            nextVoc,
            nextTemp,
            nextHum,
            nextAqi
          );
        }

        updates.push({
          ...s,
          pm25: nextPm25,
          pm10: nextPm10,
          no2: nextNo2,
          o3: nextO3,
          co2: nextCo2,
          vocPpb: nextVoc,
          temperatureC: nextTemp,
          humidityPct: nextHum,
          aqi: nextAqi,
          lastSeenAt: nowIso,
        });
      }

      if (updates.length > 0) {
        broadcastWs('sensor:tick', { stations: updates });
      }
    }, 1000);
  }

  // ==================== AUTH & USER MANAGEMENT REST API ====================
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, useSimulatedData: USE_SIMULATED_DATA });
  });

  app.get('/api/auth/admin-status', (_req, res) => {
    res.json(isAdminClaimed());
  });

  app.post('/api/auth/admin-claim', (req, res) => {
    const status = isAdminClaimed();
    if (status.claimed) {
      res.status(409).json({ error: 'Admin access is already configured.' });
      return;
    }
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    if (passcode.length < 6) {
      res.status(400).json({ error: 'Admin passcode must be at least 6 characters.' });
      return;
    }
    const hash = hashPassword(passcode);
    db.prepare(
      `INSERT INTO admin_credentials (id, password_hash, claimed_at) VALUES ('primary-admin', ?, ?)`
    ).run(hash, new Date().toISOString());

    const payload: SessionPayload = {
      userId: 'admin-root',
      email: 'admin@airaware.org',
      name: 'Platform Administrator',
      role: 'admin',
      exp: Date.now() + 12 * 3600 * 1000,
    };
    const token = createSessionToken(payload, SESSION_SECRET);
    res.status(201).json({
      token,
      user: {
        id: payload.userId,
        name: payload.name,
        email: payload.email,
        role: payload.role,
        neighborhood: 'Mission District',
        ecoPoints: 0,
      },
    });
  });

  app.post('/api/auth/admin-login', (req, res) => {
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    if (!passcode || !verifyAdminPasswordInput(passcode)) {
      res.status(401).json({ error: 'Invalid administrator passcode.' });
      return;
    }
    const payload: SessionPayload = {
      userId: 'admin-root',
      email: 'admin@airaware.org',
      name: 'Platform Administrator',
      role: 'admin',
      exp: Date.now() + 12 * 3600 * 1000,
    };
    const token = createSessionToken(payload, SESSION_SECRET);
    res.json({
      token,
      user: {
        id: payload.userId,
        name: payload.name,
        email: payload.email,
        role: payload.role,
        neighborhood: 'Mission District',
        ecoPoints: 0,
      },
    });
  });

  app.post('/api/auth/register', (req, res) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const neighborhood =
      typeof req.body?.neighborhood === 'string' && req.body.neighborhood.trim()
        ? req.body.neighborhood.trim()
        : 'Mission District';
    const requestedRole = req.body?.role === 'researcher' ? 'researcher' : 'citizen';

    if (!name || !email.includes('@') || password.length < 6) {
      res.status(400).json({ error: 'Valid name, email, and 6+ character password are required.' });
      return;
    }

    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const id = `usr-${crypto.randomBytes(6).toString('hex')}`;
    const passHash = hashPassword(password);
    db.prepare(
      `INSERT INTO users (id, name, email, password_hash, role, neighborhood, eco_points, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 0, ?)`
    ).run(id, name, email, passHash, requestedRole, neighborhood, new Date().toISOString());

    const payload: SessionPayload = {
      userId: id,
      email,
      name,
      role: requestedRole,
      exp: Date.now() + 12 * 3600 * 1000,
    };
    const token = createSessionToken(payload, SESSION_SECRET);
    res.status(201).json({
      token,
      user: {
        id,
        name,
        email,
        role: requestedRole,
        neighborhood,
        ecoPoints: 0,
      },
    });
  });

  app.post('/api/auth/login', (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    const row = db
      .prepare('SELECT * FROM users WHERE email = ?')
      .get(email) as Record<string, unknown> | undefined;
    if (!row || !verifyPassword(password, String(row.password_hash))) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const role = row.role as UserRole;
    const payload: SessionPayload = {
      userId: String(row.id),
      email: String(row.email),
      name: String(row.name),
      role,
      exp: Date.now() + 12 * 3600 * 1000,
    };
    const token = createSessionToken(payload, SESSION_SECRET);
    res.json({
      token,
      user: {
        id: String(row.id),
        name: String(row.name),
        email: String(row.email),
        role,
        neighborhood: String(row.neighborhood),
        ecoPoints: Number(row.eco_points),
      },
    });
  });

  app.get('/api/auth/me', authMiddleware(), (req: RequestWithRawBody, res) => {
    const auth = req.authUser!;
    if (auth.userId === 'admin-root') {
      res.json({
        user: {
          id: 'admin-root',
          name: 'Platform Administrator',
          email: 'admin@airaware.org',
          role: 'admin',
          neighborhood: 'Mission District',
          ecoPoints: 0,
        },
      });
      return;
    }
    const row = db
      .prepare('SELECT id, name, email, role, neighborhood, eco_points FROM users WHERE id = ?')
      .get(auth.userId) as Record<string, unknown> | undefined;
    if (!row) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    res.json({
      user: {
        id: String(row.id),
        name: String(row.name),
        email: String(row.email),
        role: row.role as UserRole,
        neighborhood: String(row.neighborhood),
        ecoPoints: Number(row.eco_points),
      },
    });
  });

  // ==================== HYPERLOCAL STATIONS & SEARCH-TO-ZOOM ====================
  app.get('/api/stations', (_req, res) => {
    res.json({
      stations: getAllStations(),
      useSimulatedData: USE_SIMULATED_DATA,
    });
  });

  app.get('/api/stations/search', (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    const stations = getAllStations();
    const result = searchNeighborhoodOrStation(q, stations);
    if (!result) {
      res.status(404).json({ error: 'No matching neighborhood or station found.' });
      return;
    }
    res.json(result);
  });

  // ==================== IOT INGESTION (HMAC-SHA256 SECURED) ====================
  const processSignedIngestion = (
    rawBody: string,
    timestampHeader: string | undefined,
    signatureHeader: string | undefined,
    sourceIp: string
  ): { status: number; body: Record<string, unknown> } => {
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(rawBody) as Record<string, unknown>;
    } catch {
      return { status: 400, body: { error: 'Malformed JSON body.' } };
    }

    const stationId = typeof parsed.stationId === 'string' ? parsed.stationId.trim() : 'unknown';

    const sigCheck = verifyHmacSignature({
      secret: IOT_HMAC_SECRET,
      timestampHeader,
      signatureHeader,
      rawBody,
    });

    const auditId = `sec-${crypto.randomBytes(6).toString('hex')}`;
    if (!sigCheck.valid) {
      db.prepare(
        `INSERT INTO security_audit_logs (id, device_id, outcome, reason, source_ip, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      ).run(auditId, stationId, sigCheck.code, sigCheck.reason, sourceIp, new Date().toISOString());

      broadcastWs('security:audit', { logs: getSecurityAuditLogs() });
      return { status: 401, body: { error: sigCheck.reason, code: sigCheck.code } };
    }

    const metrics = (parsed.metrics ?? {}) as Record<string, unknown>;
    const pm25 = Number(metrics.pm25);
    const pm10 = Number(metrics.pm10 ?? pm25 * 1.5);
    if (!stationId || !Number.isFinite(pm25) || pm25 < 0 || pm25 > 1000) {
      db.prepare(
        `INSERT INTO security_audit_logs (id, device_id, outcome, reason, source_ip, created_at)
         VALUES (?, ?, 'rejected_schema', 'Invalid stationId or pm25 bounds.', ?, ?)`
      ).run(auditId, stationId, sourceIp, new Date().toISOString());
      return { status: 400, body: { error: 'Invalid stationId or metrics.pm25 bounds.' } };
    }

    const stationRow = db.prepare('SELECT * FROM stations WHERE id = ?').get(stationId) as
      | Record<string, unknown>
      | undefined;
    if (!stationRow) {
      return { status: 404, body: { error: `Unknown IoT stationId: ${stationId}` } };
    }

    const nowIso = new Date().toISOString();
    const no2 = Number.isFinite(Number(metrics.no2)) ? Number(metrics.no2) : Number(stationRow.no2);
    const o3 = Number.isFinite(Number(metrics.o3)) ? Number(metrics.o3) : Number(stationRow.o3);
    const co2 = Number.isFinite(Number(metrics.co2)) ? Number(metrics.co2) : Number(stationRow.co2);
    const vocPpb = Number.isFinite(Number(metrics.vocPpb))
      ? Number(metrics.vocPpb)
      : Number(stationRow.voc_ppb);
    const temperatureC = Number.isFinite(Number(metrics.temperatureC))
      ? Number(metrics.temperatureC)
      : Number(stationRow.temperature_c);
    const humidityPct = Number.isFinite(Number(metrics.humidityPct))
      ? Number(metrics.humidityPct)
      : Number(stationRow.humidity_pct);
    const aqi = calculateAqiFromPm25(pm25);

    db.prepare(`
      UPDATE stations SET
        status = 'online',
        maintenance_needed = 0,
        last_seen_at = ?,
        pm25 = ?, pm10 = ?, no2 = ?, o3 = ?, co2 = ?, voc_ppb = ?,
        temperature_c = ?, humidity_pct = ?, aqi = ?
      WHERE id = ?
    `).run(nowIso, pm25, pm10, no2, o3, co2, vocPpb, temperatureC, humidityPct, aqi, stationId);

    db.prepare(`
      INSERT INTO sensor_readings (
        station_id, recorded_at, pm25, pm10, no2, o3, co2, voc_ppb,
        temperature_c, humidity_pct, aqi, is_simulated, signature_verified
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 1)
    `).run(stationId, nowIso, pm25, pm10, no2, o3, co2, vocPpb, temperatureC, humidityPct, aqi);

    db.prepare(
      `UPDATE watchdog_events SET resolved = 1, resolved_at = ? WHERE station_id = ? AND resolved = 0`
    ).run(nowIso, stationId);

    db.prepare(
      `INSERT INTO security_audit_logs (id, device_id, outcome, reason, source_ip, created_at)
       VALUES (?, ?, 'accepted', ?, ?, ?)`
    ).run(auditId, stationId, sigCheck.reason, sourceIp, nowIso);

    const updatedStations = getAllStations();
    broadcastWs('sensor:tick', { stations: updatedStations });
    broadcastWs('security:audit', { logs: getSecurityAuditLogs() });

    return {
      status: 202,
      body: {
        accepted: true,
        stationId,
        aqi,
        signatureVerified: true,
        recordedAt: nowIso,
      },
    };
  };

  app.post('/api/iot/ingest', (req: RequestWithRawBody, res) => {
    const rawBody = req.rawBody ?? JSON.stringify(req.body ?? {});
    const tsHeader = req.header('x-airaware-timestamp');
    const sigHeader = req.header('x-airaware-signature');
    const result = processSignedIngestion(rawBody, tsHeader, sigHeader, req.ip || '127.0.0.1');
    res.status(result.status).json(result.body);
  });

  // Server-side interactive ESP32 ingestion verifier (never leaks IOT_HMAC_SECRET to client)
  app.post('/api/iot/verify-demo-push', (req, res) => {
    const stationId =
      typeof req.body?.stationId === 'string' ? req.body.stationId.trim() : 'iot-mission-01';
    const pm25 = Number(req.body?.pm25 ?? 22.4);
    const tamperPayload = Boolean(req.body?.tamperPayload);
    const replayExpired = Boolean(req.body?.replayExpired);

    const payloadBody = JSON.stringify({
      stationId,
      recordedAt: new Date().toISOString(),
      metrics: {
        pm25: Number.isFinite(pm25) ? pm25 : 22.4,
        pm10: Math.round((Number.isFinite(pm25) ? pm25 : 22.4) * 1.55 * 10) / 10,
        co2: 446,
      },
      firmware: 'airaware-esp32-2.4.1',
    });

    const epochSec = replayExpired
      ? Math.floor(Date.now() / 1000) - 900
      : Math.floor(Date.now() / 1000);
    const tsStr = String(epochSec);
    let sig = computeHmacSignature(IOT_HMAC_SECRET, tsStr, payloadBody);

    // If testing tamper attack, modify payload after signing!
    const transmittedBody = tamperPayload
      ? payloadBody.replace(String(pm25), '495.0')
      : payloadBody;

    if (tamperPayload) {
      // keep original sig so signature mismatch triggers
    } else if (req.body?.missingSignature) {
      sig = '';
    }

    const result = processSignedIngestion(
      transmittedBody,
      tsStr,
      sig || undefined,
      req.ip || '127.0.0.1'
    );
    res.status(result.status).json({
      ...result.body,
      simulatedAttack: tamperPayload || replayExpired || Boolean(req.body?.missingSignature),
      signaturePreview: sig ? `${sig.slice(0, 22)}...` : 'MISSING',
    });
  });

  app.get('/api/iot/security-logs', (_req, res) => {
    res.json({ logs: getSecurityAuditLogs() });
  });

  // ==================== POLLUTION TRENDS & AI INSIGHT ====================
  app.get('/api/trends', (req, res) => {
    const stationId =
      typeof req.query.stationId === 'string' ? req.query.stationId.trim() : 'iot-mission-01';
    const stationRow = db.prepare('SELECT * FROM stations WHERE id = ?').get(stationId) as
      | Record<string, unknown>
      | undefined;

    if (!stationRow) {
      res.status(404).json({ error: 'Station not found.' });
      return;
    }

    const rows = db
      .prepare(
        `SELECT recorded_at, pm25 FROM sensor_readings WHERE station_id = ? ORDER BY recorded_at ASC LIMIT 240`
      )
      .all(stationId) as { recorded_at: string; pm25: number }[];

    const analysis = compute7DayRollingAndAnomalies(
      rows.map((r) => ({ timestamp: r.recorded_at, pm25: Number(r.pm25) })),
      String(stationRow.neighborhood)
    );

    res.json({
      stationId,
      stationName: String(stationRow.name),
      neighborhood: String(stationRow.neighborhood),
      ...analysis,
    });
  });

  // ==================== DUST & PARTICULATE OPTICAL DETECTION ====================
  app.get('/api/dust-scans', (_req, res) => {
    res.json({ scans: getDustScans(), useSimulatedData: USE_SIMULATED_DATA });
  });

  app.post('/api/dust-scans', (req, res) => {
    const sampleLabel =
      typeof req.body?.sampleLabel === 'string' && req.body.sampleLabel.trim()
        ? req.body.sampleLabel.trim().slice(0, 120)
        : 'Ambient HEPA Membrane Capture';
    const stationId = typeof req.body?.stationId === 'string' ? req.body.stationId : 'iot-mission-indoor-01';
    const imageDataUrl =
      typeof req.body?.imageUrl === 'string' &&
      (req.body.imageUrl.startsWith('data:image/') || req.body.imageUrl.startsWith('/src/assets/'))
        ? req.body.imageUrl
        : '/src/assets/images/dust_filter_membrane_1797067809574.jpg';

    // Optical pixel-luminance simulation when USE_SIMULATED_DATA=true
    const seedVal = sampleLabel.length * 7 + (Date.now() % 43);
    const densityPct = Math.round((18 + (seedVal % 62)) * 10) / 10;
    const estimatedPm10 = Math.round((densityPct * 0.85 + 6.4) * 10) / 10;
    const filterHealthStatus: DustScan['filterHealthStatus'] =
      densityPct >= 65 ? 'replace_soon' : densityPct >= 35 ? 'moderate_load' : 'clean';
    const dominantClass =
      densityPct >= 60
        ? 'Coarse Construction Silica & Diesel Soot (2.5–10 µm)'
        : densityPct >= 35
          ? 'Urban Brake Dust & Fine Carbonaceous Aerosol'
          : 'Light Ambient Pollen & Mineral Traces';

    const id = `scan-${crypto.randomBytes(6).toString('hex')}`;
    const createdAt = new Date().toISOString();

    db.prepare(`
      INSERT INTO dust_scans (
        id, station_id, sample_label, particulate_density_pct, estimated_pm10_ugm3,
        dominant_class, filter_health_status, image_url, is_simulated, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      stationId,
      sampleLabel,
      densityPct,
      estimatedPm10,
      dominantClass,
      filterHealthStatus,
      imageDataUrl,
      USE_SIMULATED_DATA ? 1 : 0,
      createdAt
    );

    res.status(201).json({
      scan: {
        id,
        stationId,
        sampleLabel,
        particulateDensityPct: densityPct,
        estimatedPm10Ugm3: estimatedPm10,
        dominantClass,
        filterHealthStatus,
        imageUrl: imageDataUrl,
        isSimulated: USE_SIMULATED_DATA,
        createdAt,
      },
    });
  });

  // ==================== POLLUTION REPORTS (AUTHORITIES & PDF EVIDENCE) ====================
  app.get('/api/reports', (_req, res) => {
    res.json({ reports: getAllReports() });
  });

  app.post('/api/reports', optionalAuthMiddleware, (req: RequestWithRawBody, res) => {
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const category = typeof req.body?.category === 'string' ? req.body.category : 'vehicle_exhaust';
    const severity = typeof req.body?.severity === 'string' ? req.body.severity : 'moderate';
    const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';
    const neighborhood =
      typeof req.body?.neighborhood === 'string' && req.body.neighborhood.trim()
        ? req.body.neighborhood.trim()
        : 'Mission District';
    const latitude = Number(req.body?.latitude);
    const longitude = Number(req.body?.longitude);
    const measuredPm25 =
      req.body?.measuredPm25 !== undefined && req.body?.measuredPm25 !== null
        ? Number(req.body.measuredPm25)
        : null;

    if (!title || !description || !Number.isFinite(latitude) || !Number.isFinite(longitude)) {
      res.status(400).json({ error: 'Title, description, and valid GPS coordinates are required.' });
      return;
    }

    const validCategories = [
      'vehicle_exhaust',
      'construction_dust',
      'industrial_plume',
      'open_burning',
      'chemical_odor',
    ];
    const validSeverities = ['low', 'moderate', 'high', 'critical'];
    if (!validCategories.includes(category) || !validSeverities.includes(severity)) {
      res.status(400).json({ error: 'Invalid category or severity value.' });
      return;
    }

    const rawImageUrl = typeof req.body?.imageUrl === 'string' ? req.body.imageUrl : null;
    const safeImageUrl =
      rawImageUrl &&
      (rawImageUrl.startsWith('data:image/') || rawImageUrl.startsWith('/src/assets/images/'))
        ? rawImageUrl
        : '/src/assets/images/evidence_traffic_smog_1797067810406.jpg';

    const id = `rep-${crypto.randomBytes(4).toString('hex')}`;
    const createdAt = new Date().toISOString();
    const reporterName =
      req.authUser?.name ??
      (typeof req.body?.reporterName === 'string' && req.body.reporterName.trim()
        ? req.body.reporterName.trim()
        : 'Community Observer');

    db.prepare(`
      INSERT INTO pollution_reports (
        id, reporter_id, reporter_name, title, category, severity, description,
        neighborhood, latitude, longitude, image_url, measured_pm25, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'submitted', ?)
    `).run(
      id,
      req.authUser?.userId ?? null,
      reporterName,
      title.slice(0, 140),
      category,
      severity,
      description.slice(0, 1200),
      neighborhood.slice(0, 80),
      latitude,
      longitude,
      safeImageUrl,
      Number.isFinite(measuredPm25) ? measuredPm25 : null,
      createdAt
    );

    const newReport: PollutionReport = {
      id,
      reporterId: req.authUser?.userId ?? null,
      reporterName,
      title: title.slice(0, 140),
      category: category as PollutionReport['category'],
      severity: severity as PollutionReport['severity'],
      description: description.slice(0, 1200),
      neighborhood: neighborhood.slice(0, 80),
      latitude,
      longitude,
      imageUrl: safeImageUrl,
      measuredPm25: Number.isFinite(measuredPm25) ? measuredPm25 : null,
      status: 'submitted',
      createdAt,
    };

    broadcastWs('report:created', { report: newReport });
    res.status(201).json({ report: newReport });
  });

  app.patch(
    '/api/reports/:id/status',
    authMiddleware(['admin']),
    (req: RequestWithRawBody, res) => {
      const status = typeof req.body?.status === 'string' ? req.body.status : '';
      if (!['submitted', 'under_review', 'dispatched', 'resolved'].includes(status)) {
        res.status(400).json({ error: 'Invalid report status.' });
        return;
      }
      const info = db
        .prepare('UPDATE pollution_reports SET status = ? WHERE id = ?')
        .run(status, req.params.id);
      if (info.changes === 0) {
        res.status(404).json({ error: 'Report not found.' });
        return;
      }
      res.json({ ok: true, id: req.params.id, status });
    }
  );

  // ==================== ECO-LEADERBOARD & ADMIN VERIFICATION QUEUE ====================
  app.get('/api/eco/leaderboard', (_req, res) => {
    res.json({
      leaderboard: getLeaderboard(),
      submissions: getAllEcoSubmissions(),
    });
  });

  app.post('/api/eco/submissions', optionalAuthMiddleware, (req: RequestWithRawBody, res) => {
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim() : '';
    const activityType =
      typeof req.body?.activityType === 'string' ? req.body.activityType : 'bike_commute';

    const activityPointsMap: Record<string, number> = {
      bike_commute: 75,
      tree_planting: 150,
      solar_audit: 110,
      filter_maintenance: 120,
      transit_week: 90,
    };

    if (!title || !notes || !activityPointsMap[activityType]) {
      res.status(400).json({ error: 'Valid activity type, title, and verification notes are required.' });
      return;
    }

    const userId = req.authUser?.userId && req.authUser.userId !== 'admin-root'
      ? req.authUser.userId
      : 'usr-maya';
    const userRow = db.prepare('SELECT id, name FROM users WHERE id = ?').get(userId) as
      | { id: string; name: string }
      | undefined;

    const resolvedUserId = userRow?.id ?? 'usr-maya';
    const resolvedUserName = userRow?.name ?? req.authUser?.name ?? 'Maya Lin';

    const id = `eco-${crypto.randomBytes(4).toString('hex')}`;
    const createdAt = new Date().toISOString();
    const pointsRequested = activityPointsMap[activityType];

    // Points are NEVER awarded here; status starts strictly as 'pending' for Admin Verification Queue!
    db.prepare(`
      INSERT INTO eco_submissions (
        id, user_id, user_name, activity_type, title, notes, points_requested,
        status, reviewed_by, reviewed_at, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', NULL, NULL, ?)
    `).run(
      id,
      resolvedUserId,
      resolvedUserName,
      activityType,
      title.slice(0, 120),
      notes.slice(0, 600),
      pointsRequested,
      createdAt
    );

    const submission: EcoSubmission = {
      id,
      userId: resolvedUserId,
      userName: resolvedUserName,
      activityType: activityType as EcoSubmission['activityType'],
      title: title.slice(0, 120),
      notes: notes.slice(0, 600),
      pointsRequested,
      status: 'pending',
      reviewedBy: null,
      reviewedAt: null,
      createdAt,
    };

    broadcastWs('eco:submitted', { submission });
    res.status(201).json({ submission });
  });

  app.patch(
    '/api/eco/submissions/:id/verify',
    authMiddleware(['admin']),
    (req: RequestWithRawBody, res) => {
      const decision = req.body?.decision === 'approved' ? 'approved' : req.body?.decision === 'rejected' ? 'rejected' : null;
      if (!decision) {
        res.status(400).json({ error: 'Decision must be "approved" or "rejected".' });
        return;
      }

      const sub = db
        .prepare('SELECT * FROM eco_submissions WHERE id = ?')
        .get(req.params.id) as Record<string, unknown> | undefined;
      if (!sub) {
        res.status(404).json({ error: 'Submission not found.' });
        return;
      }
      if (sub.status !== 'pending') {
        res.status(409).json({ error: 'Submission has already been reviewed.' });
        return;
      }

      const nowIso = new Date().toISOString();
      db.exec('BEGIN');
      try {
        db.prepare(
          `UPDATE eco_submissions SET status = ?, reviewed_by = ?, reviewed_at = ? WHERE id = ?`
        ).run(decision, req.authUser!.name, nowIso, req.params.id);

        if (decision === 'approved') {
          db.prepare('UPDATE users SET eco_points = eco_points + ? WHERE id = ?').run(
            Number(sub.points_requested),
            String(sub.user_id)
          );
        }
        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }

      const leaderboard = getLeaderboard();
      const submissions = getAllEcoSubmissions();
      broadcastWs('eco:verified', { leaderboard, submissions });
      res.json({ ok: true, decision, leaderboard, submissions });
    }
  );

  // ==================== ADMIN WATCHDOG & USER MANAGEMENT ====================
  app.get('/api/admin/watchdog', (_req, res) => {
    runWatchdogPass();
    res.json({
      events: getWatchdogEvents(),
      stations: getAllStations(),
    });
  });

  app.post(
    '/api/admin/watchdog/:stationId/restore',
    authMiddleware(['admin']),
    (req: RequestWithRawBody, res) => {
      const stationId = req.params.stationId;
      const nowIso = new Date().toISOString();
      const info = db
        .prepare(
          `UPDATE stations SET status = 'online', maintenance_needed = 0, last_seen_at = ? WHERE id = ?`
        )
        .run(nowIso, stationId);
      if (info.changes === 0) {
        res.status(404).json({ error: 'Station not found.' });
        return;
      }

      const st = db.prepare('SELECT name FROM stations WHERE id = ?').get(stationId) as {
        name: string;
      };
      db.prepare(
        `UPDATE watchdog_events SET resolved = 1, resolved_at = ? WHERE station_id = ? AND resolved = 0`
      ).run(nowIso, stationId);

      const evtId = `wd-${crypto.randomBytes(6).toString('hex')}`;
      db.prepare(
        `INSERT INTO watchdog_events (id, station_id, station_name, event_type, minutes_since_last_push, resolved, created_at, resolved_at)
         VALUES (?, ?, ?, 'restored', 0, 1, ?, ?)`
      ).run(evtId, stationId, st.name, nowIso, nowIso);

      broadcastWs('sensor:status', {
        stationId,
        status: 'online',
        maintenanceNeeded: false,
        stations: getAllStations(),
      });
      res.json({ ok: true, stations: getAllStations(), events: getWatchdogEvents() });
    }
  );

  app.post(
    '/api/admin/watchdog/:stationId/simulate-stale',
    authMiddleware(['admin']),
    (req, res) => {
      const stationId = req.params.stationId;
      const staleIso = new Date(Date.now() - 20 * 60 * 1000).toISOString();
      const info = db
        .prepare('UPDATE stations SET last_seen_at = ? WHERE id = ?')
        .run(staleIso, stationId);
      if (info.changes === 0) {
        res.status(404).json({ error: 'Station not found.' });
        return;
      }
      runWatchdogPass();
      res.json({ ok: true, stations: getAllStations(), events: getWatchdogEvents() });
    }
  );

  app.get('/api/admin/users', authMiddleware(['admin']), (_req, res) => {
    const rows = db
      .prepare(
        'SELECT id, name, email, role, neighborhood, eco_points, created_at FROM users ORDER BY created_at DESC'
      )
      .all() as Record<string, unknown>[];
    res.json({
      users: rows.map((r) => ({
        id: String(r.id),
        name: String(r.name),
        email: String(r.email),
        role: r.role as UserRole,
        neighborhood: String(r.neighborhood),
        ecoPoints: Number(r.eco_points),
        createdAt: String(r.created_at),
      })),
    });
  });

  app.patch('/api/admin/users/:id/role', authMiddleware(['admin']), (req, res) => {
    const role = typeof req.body?.role === 'string' ? req.body.role : '';
    if (!['citizen', 'researcher', 'admin'].includes(role)) {
      res.status(400).json({ error: 'Invalid role.' });
      return;
    }
    const info = db.prepare('UPDATE users SET role = ? WHERE id = ?').run(role, req.params.id);
    if (info.changes === 0) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    res.json({ ok: true, id: req.params.id, role });
  });

  // ==================== CITIZEN SCIENCE PORTAL & CSV EXPORT ====================
  app.get('/api/citizen-science/datasets', (req, res) => {
    const stationFilter =
      typeof req.query.stationId === 'string' && req.query.stationId !== 'all'
        ? req.query.stationId
        : null;
    const limit = Math.min(200, Math.max(10, Number(req.query.limit ?? 50)));

    const rows = stationFilter
      ? (db
          .prepare(
            `SELECT r.*, s.name as station_name, s.neighborhood, s.station_type, s.latitude, s.longitude
             FROM sensor_readings r
             JOIN stations s ON s.id = r.station_id
             WHERE r.station_id = ?
             ORDER BY r.recorded_at DESC
             LIMIT ?`
          )
          .all(stationFilter, limit) as Record<string, unknown>[])
      : (db
          .prepare(
            `SELECT r.*, s.name as station_name, s.neighborhood, s.station_type, s.latitude, s.longitude
             FROM sensor_readings r
             JOIN stations s ON s.id = r.station_id
             ORDER BY r.recorded_at DESC
             LIMIT ?`
          )
          .all(limit) as Record<string, unknown>[]);

    res.json({
      totalCount: (
        db.prepare('SELECT COUNT(*) as cnt FROM sensor_readings').get() as { cnt: number }
      ).cnt,
      rows: rows.map((r) => ({
        id: Number(r.id),
        stationId: String(r.station_id),
        stationName: String(r.station_name),
        neighborhood: String(r.neighborhood),
        stationType: String(r.station_type),
        latitude: Number(r.latitude),
        longitude: Number(r.longitude),
        recordedAt: String(r.recorded_at),
        pm25: Number(r.pm25),
        pm10: Number(r.pm10),
        no2: Number(r.no2),
        o3: Number(r.o3),
        co2: Number(r.co2),
        vocPpb: Number(r.voc_ppb),
        temperatureC: Number(r.temperature_c),
        humidityPct: Number(r.humidity_pct),
        aqi: Number(r.aqi),
        isSimulated: Boolean(r.is_simulated),
        signatureVerified: Boolean(r.signature_verified),
      })),
    });
  });

  app.get('/api/citizen-science/export.csv', (req, res) => {
    const stationFilter =
      typeof req.query.stationId === 'string' && req.query.stationId !== 'all'
        ? req.query.stationId
        : null;

    const rows = stationFilter
      ? (db
          .prepare(
            `SELECT r.*, s.name as station_name, s.neighborhood, s.station_type, s.latitude, s.longitude
             FROM sensor_readings r
             JOIN stations s ON s.id = r.station_id
             WHERE r.station_id = ?
             ORDER BY r.recorded_at DESC
             LIMIT 2000`
          )
          .all(stationFilter) as Record<string, unknown>[])
      : (db
          .prepare(
            `SELECT r.*, s.name as station_name, s.neighborhood, s.station_type, s.latitude, s.longitude
             FROM sensor_readings r
             JOIN stations s ON s.id = r.station_id
             ORDER BY r.recorded_at DESC
             LIMIT 2000`
          )
          .all() as Record<string, unknown>[]);

    const escapeCsv = (val: unknown) => {
      const str = String(val ?? '');
      if (str.includes(',') || str.includes('"') || str.includes('\n')) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    const headers = [
      'reading_id',
      'station_id',
      'station_name',
      'neighborhood',
      'station_type',
      'latitude',
      'longitude',
      'recorded_at_utc',
      'pm25_ugm3',
      'pm10_ugm3',
      'no2_ppb',
      'o3_ppb',
      'co2_ppm',
      'voc_ppb',
      'temperature_c',
      'humidity_pct',
      'epa_aqi',
      'is_simulated',
      'hmac_signature_verified',
    ];

    const lines = [headers.join(',')];
    for (const r of rows) {
      lines.push(
        [
          r.id,
          r.station_id,
          r.station_name,
          r.neighborhood,
          r.station_type,
          r.latitude,
          r.longitude,
          r.recorded_at,
          r.pm25,
          r.pm10,
          r.no2,
          r.o3,
          r.co2,
          r.voc_ppb,
          r.temperature_c,
          r.humidity_pct,
          r.aqi,
          r.is_simulated ? 'true' : 'false',
          r.signature_verified ? 'true' : 'false',
        ]
          .map(escapeCsv)
          .join(',')
      );
    }

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="airaware-citizen-science-${stationFilter ?? 'all'}.csv"`
    );
    res.send(lines.join('\n'));
  });

  app.get('/api/docs/iot', (_req, res) => {
    const docPath = path.resolve(process.cwd(), 'docs', 'api-iot.md');
    const content = fs.existsSync(docPath) ? fs.readFileSync(docPath, 'utf8') : '';
    res.json({ markdown: content });
  });

  // ==================== VITE DEV OR STATIC DIST SERVING ====================
  const isProd = process.env.NODE_ENV === 'production';
  const distPath = path.resolve(process.cwd(), 'dist');

  if (!isProd || !fs.existsSync(distPath)) {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`AirAware full-stack server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start AirAware server:', err);
  process.exit(1);
});
