import School from '../models/School.js';
import PlatformSettings from '../models/PlatformSettings.js';
import User from '../models/User.js';
import SubscriptionPayment from '../models/SubscriptionPayment.js';
import { sendEmail } from '../services/emailService.js';
import { writeAuditLog } from '../services/auditService.js';
import { escapeHtml } from '../utils/sanitize.js';
import logger from '../config/logger.js';

/**
 * Check for schools whose subscription has expired and flip their status.
 * Daily job.
 */
export async function checkExpiredSubscriptions(env) {
  const now = new Date();
  const expiredSchools = await School.find({
    status: 'active',
    subscriptionEndsAt: { $lt: now },
  });

  logger.info({ count: expiredSchools.length }, 'Checking expired subscriptions');

  for (const school of expiredSchools) {
    school.status = 'expired';
    await school.save();

    // Invalidate non-admin user tokens
    await User.updateMany(
      { schoolId: school._id, role: { $ne: 'school_admin' } },
      { $inc: { tokenVersion: 1 } }
    ).setOptions({ _skipTenantCheck: true });

    // Send expiry notification email to school admin
    const platform = await PlatformSettings.getGlobal();
    if (school.adminEmail && platform.subscriptionEmailEnabled) {
      sendEmail({
        to: school.adminEmail,
        subject: `Your ${env.APP_NAME} Subscription Has Expired`,
        html: `
          <h2>Subscription Expired</h2>
          <p>Dear ${escapeHtml(school.adminName || 'Admin')},</p>
          <p>Your subscription for <strong>${escapeHtml(school.name)}</strong> expired on ${new Date(school.subscriptionEndsAt).toLocaleDateString('en-IN')}.</p>
          <p>Your data is completely safe and intact. To restore full access for your teachers, students, and parents, please log in as administrator and renew your subscription.</p>
          <p><a href="${env.buildSchoolUrl(school.slug)}/login/admin" style="background:#2563eb;color:#fff;padding:10px 20px;text-decoration:none;border-radius:5px;">Renew Now</a></p>
          <p>— ${escapeHtml(env.APP_NAME)} Team (A product of ${escapeHtml(env.APP_PARENT_COMPANY)})</p>
        `,
        env,
      }).catch(() => {});
    }

    await writeAuditLog({
      action: 'school_subscription_expired',
      category: 'school',
      targetType: 'School',
      targetId: school._id,
      targetName: school.name,
      schoolId: school._id,
    });
  }

  return expiredSchools.length;
}

/**
 * Send renewal reminder emails at 30, 7, and 1 days before expiry.
 */
export async function sendSubscriptionReminders(env) {
  const platform = await PlatformSettings.getGlobal();
  if (!platform.subscriptionEmailEnabled) return 0;

  const now = new Date();
  const daysToCheck = [30, 7, 1];
  let sentCount = 0;

  for (const days of daysToCheck) {
    const targetStart = new Date(now.getTime() + (days - 0.5) * 24 * 60 * 60 * 1000);
    const targetEnd = new Date(now.getTime() + (days + 0.5) * 24 * 60 * 60 * 1000);

    const schools = await School.find({
      status: 'active',
      subscriptionEndsAt: { $gte: targetStart, $lte: targetEnd },
    });

    for (const school of schools) {
      if (school.adminEmail) {
        await sendEmail({
          to: school.adminEmail,
          subject: `Reminder: ${school.name} Subscription Expires in ${days} Day(s)`,
          html: `
            <h2>Subscription Expiry Reminder</h2>
            <p>Dear ${escapeHtml(school.adminName || 'Admin')},</p>
            <p>Your ${escapeHtml(env.APP_NAME)} subscription for <strong>${escapeHtml(school.name)}</strong> will expire in <strong>${days} day(s)</strong> on ${new Date(school.subscriptionEndsAt).toLocaleDateString('en-IN')}.</p>
            <p>Renew today to ensure uninterrupted access for your students, parents, and staff.</p>
            <p><a href="${env.buildSchoolUrl(school.slug)}/subscription/renew" style="background:#2563eb;color:#fff;padding:10px 20px;text-decoration:none;border-radius:5px;">Renew Subscription</a></p>
            <p>— ${escapeHtml(env.APP_NAME)} Team (A product of ${escapeHtml(env.APP_PARENT_COMPANY)})</p>
          `,
          env,
        }).catch(() => {});
        sentCount++;
      }
    }
  }

  return sentCount;
}

/**
 * Cleanup stale pending orders older than 72 hours.
 */
export async function cleanupStalePendingOrders() {
  const cutoff = new Date(Date.now() - 72 * 60 * 60 * 1000);
  const result = await SubscriptionPayment.deleteMany({
    status: 'pending',
    createdAt: { $lt: cutoff },
  });
  logger.info({ deleted: result.deletedCount }, 'Cleaned up stale pending subscription orders');
  return result.deletedCount;
}
