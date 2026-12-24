import AuditLog from '../models/AuditLog.js';
import { getTenantContext } from '../utils/asyncLocalStorage.js';
import logger from '../config/logger.js';

/**
 * Write an audit log entry.
 * Works both inside and outside tenant context.
 */
export async function writeAuditLog({
  action,
  category = 'system',
  userId = null,
  userName = '',
  userRole = '',
  targetType = '',
  targetId = null,
  targetName = '',
  details = {},
  ip = '',
  userAgent = '',
  requestId = '',
  schoolId = null,
}) {
  try {
    const ctx = getTenantContext();
    const effectiveSchoolId = schoolId || ctx?.schoolId || null;

    await AuditLog.create({
      action,
      category,
      userId,
      userName,
      userRole,
      targetType,
      targetId,
      targetName,
      details,
      ip,
      userAgent,
      requestId,
      schoolId: effectiveSchoolId,
    });
  } catch (err) {
    // Audit log failure should not crash the request
    logger.error({ err, action }, 'Failed to write audit log');
  }
}
