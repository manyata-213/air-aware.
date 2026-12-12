import crypto from 'node:crypto';

export function computeHmacSignature(
  secret: string,
  timestamp: string,
  rawBody: string
): string {
  const canonical = `${timestamp}.${rawBody}`;
  const digest = crypto.createHmac('sha256', secret).update(canonical).digest('hex');
  return `sha256=${digest}`;
}

export interface HmacVerificationInput {
  secret: string;
  timestampHeader: string | undefined;
  signatureHeader: string | undefined;
  rawBody: string;
  nowEpochSec?: number;
  maxSkewSec?: number;
}

export interface HmacVerificationResult {
  valid: boolean;
  code: 'accepted' | 'rejected_signature' | 'rejected_replay';
  reason: string;
}

export function verifyHmacSignature(
  input: HmacVerificationInput
): HmacVerificationResult {
  const {
    secret,
    timestampHeader,
    signatureHeader,
    rawBody,
    nowEpochSec = Math.floor(Date.now() / 1000),
    maxSkewSec = 300,
  } = input;

  if (!timestampHeader || !signatureHeader) {
    return {
      valid: false,
      code: 'rejected_signature',
      reason: 'Missing X-AirAware-Timestamp or X-AirAware-Signature header.',
    };
  }

  const parsedTs = Number(timestampHeader);
  if (!Number.isFinite(parsedTs) || parsedTs <= 0) {
    return {
      valid: false,
      code: 'rejected_replay',
      reason: 'Invalid X-AirAware-Timestamp epoch value.',
    };
  }

  if (Math.abs(nowEpochSec - parsedTs) > maxSkewSec) {
    return {
      valid: false,
      code: 'rejected_replay',
      reason: `Timestamp skew exceeds ${maxSkewSec}s replay protection window.`,
    };
  }

  const expected = computeHmacSignature(secret, timestampHeader, rawBody);
  const expectedBuf = Buffer.from(expected, 'utf8');
  const providedBuf = Buffer.from(signatureHeader.trim().toLowerCase(), 'utf8');

  if (expectedBuf.length !== providedBuf.length) {
    return {
      valid: false,
      code: 'rejected_signature',
      reason: 'HMAC-SHA256 signature length mismatch — potential data injection blocked.',
    };
  }

  const match = crypto.timingSafeEqual(expectedBuf, providedBuf);
  if (!match) {
    return {
      valid: false,
      code: 'rejected_signature',
      reason: 'HMAC-SHA256 digest verification failed — payload tampered or untrusted secret.',
    };
  }

  return {
    valid: true,
    code: 'accepted',
    reason: 'HMAC-SHA256 signature and replay window verified.',
  };
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, originalHex] = parts;
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  const originalBuf = Buffer.from(originalHex, 'hex');
  if (derivedBuf.length !== originalBuf.length) return false;
  return crypto.timingSafeEqual(derivedBuf, originalBuf);
}

export interface SessionPayload {
  userId: string;
  email: string;
  name: string;
  role: 'citizen' | 'researcher' | 'admin';
  exp: number;
}

export function createSessionToken(payload: SessionPayload, secret: string): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(
  token: string,
  secret: string,
  nowMs = Date.now()
): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, providedSig] = parts;
  const expectedSig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  const providedBuf = Buffer.from(providedSig, 'utf8');
  if (expectedBuf.length !== providedBuf.length) return null;
  if (!crypto.timingSafeEqual(expectedBuf, providedBuf)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed.exp || parsed.exp < nowMs) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function evaluateWatchdogStatus(
  lastSeenAtIso: string,
  nowMs = Date.now(),
  thresholdMinutes = 15
): { isOffline: boolean; minutesSinceLastPush: number } {
  const lastMs = new Date(lastSeenAtIso).getTime();
  if (!Number.isFinite(lastMs)) {
    return { isOffline: true, minutesSinceLastPush: thresholdMinutes + 1 };
  }
  const minutesSinceLastPush = Math.max(0, Math.round(((nowMs - lastMs) / 60000) * 10) / 10);
  return {
    isOffline: minutesSinceLastPush >= thresholdMinutes,
    minutesSinceLastPush,
  };
}
