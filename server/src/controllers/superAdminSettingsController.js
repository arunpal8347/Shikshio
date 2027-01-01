import { z } from 'zod';
import PlatformSettings from '../models/PlatformSettings.js';
import School from '../models/School.js';
import { writeAuditLog } from '../services/auditService.js';
import { maskString } from '../utils/crypto.js';
import { successResponse } from '../utils/apiResponse.js';

export function createSuperAdminSettingsController(env = null) {
  return {
    /**
     * GET /api/v1/super-admin/settings
     */
    async getSettings(req, res, next) {
      try {
        const settings = await PlatformSettings.getGlobal();
        const keyId = env?.OWNER_RAZORPAY_KEY_ID || '';
        const mode = keyId.startsWith('rzp_live_') ? 'live' : 'test';
        const webhookUrl = env
          ? `${env.FRONTEND_PROTOCOL}://${env.ROOT_DOMAIN}/api/v1/webhooks/razorpay/owner`
          : '';

        return successResponse(res, {
          ...settings.toObject(),
          ownerGateway: {
            configured: Boolean(keyId && env?.OWNER_RAZORPAY_KEY_SECRET),
            mode,
            maskedKeyId: keyId ? maskString(keyId, 4) : '',
            hasWebhookSecret: Boolean(env?.OWNER_RAZORPAY_WEBHOOK_SECRET),
            webhookUrl,
            requiredEvents: ['payment.captured', 'payment.failed', 'order.paid'],
          },
          issuerDefaults: env ? {
            billingCompanyName: env.APP_PARENT_COMPANY,
            billingOwnerName: env.APP_OWNER_NAME || '',
            billingSupportEmail: env.APP_SUPPORT_EMAIL,
            billingPhone: env.APP_COMPANY_PHONE || '',
            billingAddress: env.APP_COMPANY_ADDRESS || '',
            billingGstin: env.APP_COMPANY_GSTIN || '',
          } : undefined,
        });
      } catch (err) {
        next(err);
      }
    },

    /**
     * PUT /api/v1/super-admin/settings
     * Update global email/notification controls and SaaS billing issuer profile.
     */
    async updateSettings(req, res, next) {
      try {
        const schema = z.object({
          absentEmailEnabled: z.boolean().optional(),
          feeReceiptEmailEnabled: z.boolean().optional(),
          feeReminderEmailEnabled: z.boolean().optional(),
          subscriptionEmailEnabled: z.boolean().optional(),
          authEmailEnabled: z.boolean().optional(),
          billingCompanyName: z.string().max(120).optional(),
          billingOwnerName: z.string().max(120).optional(),
          billingPhone: z.string().max(30).optional(),
          billingAddress: z.string().max(300).optional(),
          billingGstin: z.string().max(30).optional(),
          billingSupportEmail: z.string().email().or(z.literal('')).optional(),
          applyToAllSchools: z.boolean().optional().default(false),
        }).strict();

        const data = schema.parse(req.body);
        const { applyToAllSchools, ...fields } = data;

        const settings = await PlatformSettings.findOneAndUpdate(
          { key: 'global' },
          {
            $set: {
              ...fields,
              updatedBy: req.user.id,
            },
          },
          { upsert: true, new: true, setDefaultsOnInsert: true }
        );

        let syncedSchools = 0;
        if (applyToAllSchools) {
          const schoolUpdate = {};
          if (typeof fields.absentEmailEnabled === 'boolean') {
            schoolUpdate.absentNotificationsEnabled = fields.absentEmailEnabled;
          }
          if (typeof fields.feeReceiptEmailEnabled === 'boolean') {
            schoolUpdate.feeReceiptEmailEnabled = fields.feeReceiptEmailEnabled;
          }
          if (typeof fields.feeReminderEmailEnabled === 'boolean') {
            schoolUpdate.feeReminderEnabled = fields.feeReminderEmailEnabled;
          }
          if (Object.keys(schoolUpdate).length > 0) {
            const result = await School.updateMany({}, { $set: schoolUpdate });
            syncedSchools = result.modifiedCount || 0;
          }
        }

        await writeAuditLog({
          action: 'platform_email_settings_updated',
          category: 'settings',
          userId: req.user.id,
          userName: req.user.email,
          userRole: 'super_admin',
          details: { ...fields, applyToAllSchools, syncedSchools },
          ip: req.ip,
          requestId: req.id,
        });

        return successResponse(res, { settings, syncedSchools }, 'Platform email settings updated');
      } catch (err) {
        if (err instanceof z.ZodError) {
          return res.status(400).json({ success: false, message: 'Validation error', errors: err.issues });
        }
        next(err);
      }
    },
  };
}
