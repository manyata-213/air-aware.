import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeHmacSignature,
  createSessionToken,
  evaluateWatchdogStatus,
  hashPassword,
  verifyHmacSignature,
  verifyPassword,
  verifySessionToken,
} from './security';

test('verifyHmacSignature accepts valid signed ESP32 payload and rejects tampering/replay', () => {
  const secret = 'test-esp32-hmac-secret';
  const ts = '1797067800';
  const body = JSON.stringify({ stationId: 'iot-mission-01', metrics: { pm25: 19.2 } });
  const sig = computeHmacSignature(secret, ts, body);

  const ok = verifyHmacSignature({
    secret,
    timestampHeader: ts,
    signatureHeader: sig,
    rawBody: body,
    nowEpochSec: 1797067810,
  });
  assert.equal(ok.valid, true);
  assert.equal(ok.code, 'accepted');

  const tampered = verifyHmacSignature({
    secret,
    timestampHeader: ts,
    signatureHeader: sig,
    rawBody: JSON.stringify({ stationId: 'iot-mission-01', metrics: { pm25: 499.0 } }),
    nowEpochSec: 1797067810,
  });
  assert.equal(tampered.valid, false);
  assert.equal(tampered.code, 'rejected_signature');

  const replayed = verifyHmacSignature({
    secret,
    timestampHeader: ts,
    signatureHeader: sig,
    rawBody: body,
    nowEpochSec: 1797068900,
  });
  assert.equal(replayed.valid, false);
  assert.equal(replayed.code, 'rejected_replay');
});

test('password hashing and session token verification work securely', () => {
  const hash = hashPassword('AirAware2026!');
  assert.equal(verifyPassword('AirAware2026!', hash), true);
  assert.equal(verifyPassword('WrongPass!', hash), false);

  const secret = 'session-secret-key';
  const token = createSessionToken(
    {
      userId: 'usr-1',
      email: 'researcher@airaware.org',
      name: 'Dr. Elena Vance',
      role: 'researcher',
      exp: Date.now() + 60000,
    },
    secret
  );
  const parsed = verifySessionToken(token, secret);
  assert.ok(parsed);
  assert.equal(parsed.role, 'researcher');
  assert.equal(verifySessionToken(token + 'x', secret), null);
});

test('evaluateWatchdogStatus flags sensors silent for >= 15 minutes as offline', () => {
  const now = new Date('2026-12-12T10:00:00.000Z').getTime();
  const active = evaluateWatchdogStatus('2026-12-12T09:50:00.000Z', now, 15);
  assert.equal(active.isOffline, false);
  assert.equal(active.minutesSinceLastPush, 10);

  const stale = evaluateWatchdogStatus('2026-12-12T09:42:00.000Z', now, 15);
  assert.equal(stale.isOffline, true);
  assert.equal(stale.minutesSinceLastPush, 18);
});
