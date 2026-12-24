import crypto from 'crypto';
import OtpAccessGuard from '../models/OtpAccessGuard.js';
import { AppError } from '../middleware/errorHandler.js';

const MAX_INVALID_EMAIL_ATTEMPTS = 3;
const BLOCK_DURATION_MS = 30 * 60 * 1000; // 30 minutes

function extractKeys(req) {
  const ip = String(req.ip || req.socket?.remoteAddress || 'unknown').trim().slice(0, 80);
  const rawDeviceId = String(req.headers['x-device-id'] || '').trim().slice(0, 100);
  const ua = String(req.headers['user-agent'] || 'unknown').trim();
  const deviceFingerprint = rawDeviceId
    ? `dev:${rawDeviceId}`
    : `ua:${crypto.createHash('sha256').update(`${ip}|${ua}`).digest('hex').slice(0, 24)}`;

  return [`ip:${ip}`, deviceFingerprint];
}

export async function assertOtpEmailNotBlocked(scope, req) {
  const keys = extractKeys(req);
  const now = new Date();
  const blocked = await OtpAccessGuard.findOne({
    scope,
    key: { $in: keys },
    blockedUntil: { $gt: now },
  }).lean();

  if (blocked) {
    const minsLeft = Math.max(1, Math.ceil((new Date(blocked.blockedUntil) - now) / 60000));
    throw new AppError(
      `Too many invalid email attempts. Blocked for ${minsLeft} minute(s) on this IP and device.`,
      429
    );
  }
}

export async function recordInvalidOtpEmailAttempt(scope, req) {
  const keys = extractKeys(req);
  const now = new Date();
  const expiry = new Date(now.getTime() + 24 * 60 * 60 * 1000);

  let highestFail = 0;
  for (const key of keys) {
    const doc = await OtpAccessGuard.findOneAndUpdate(
      { scope, key },
      {
        $inc: { failCount: 1 },
        $set: { expiresAt: expiry },
      },
      { upsert: true, new: true }
    );
    if (doc.failCount > highestFail) highestFail = doc.failCount;
  }

  if (highestFail >= MAX_INVALID_EMAIL_ATTEMPTS) {
    const blockedUntil = new Date(now.getTime() + BLOCK_DURATION_MS);
    await OtpAccessGuard.updateMany(
      { scope, key: { $in: keys } },
      { $set: { blockedUntil, expiresAt: expiry } }
    );
    throw new AppError(
      'Invalid email entered 3 times. Blocked for 30 minutes for this IP and device.',
      429
    );
  }

  const remaining = MAX_INVALID_EMAIL_ATTEMPTS - highestFail;
  throw new AppError(
    `Invalid admin email address. ${remaining} attempt(s) left before a 30-minute block.`,
    400
  );
}

export async function clearInvalidOtpEmailAttempts(scope, req) {
  const keys = extractKeys(req);
  await OtpAccessGuard.deleteMany({ scope, key: { $in: keys } });
}
