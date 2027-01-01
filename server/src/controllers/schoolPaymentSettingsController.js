import { z } from 'zod';
import SchoolPaymentSettings from '../models/SchoolPaymentSettings.js';
import { encrypt, maskString } from '../utils/crypto.js';
import { RazorpayService } from '../services/razorpayService.js';
import { getDecryptedSchoolPaymentSettings } from '../services/feeService.js';
import { writeAuditLog } from '../services/auditService.js';
import { successResponse, errorResponse } from '../utils/apiResponse.js';
import { AppError } from '../middleware/errorHandler.js';

export function createSchoolPaymentSettingsController(env) {
  return {
    /**
     * GET /api/v1/settings/razorpay
     * Returns masked credentials, mode, test status, and exact webhook URL to copy.
     * Secrets are NEVER returned in plain text.
     */
    async getSettings(req, res, next) {
      try {
        const settings = await SchoolPaymentSettings.findOne({});

        const school = req.school;
        const schoolUrl = env.buildSchoolUrl(school.slug);
        const webhookUrl = `${schoolUrl}/api/v1/webhooks/razorpay/school/${school._id}`;

        if (!settings || !settings.isConfigured) {
          return successResponse(res, {
            isConfigured: false,
            isEnabled: false,
            mode: 'test',
            webhookUrl,
            requiredEvents: ['payment.captured', 'payment.failed', 'order.paid'],
            message: 'Online payment not enabled, please pay at school',
          });
        }

        let maskedKeyId = '****';
        if (settings.encryptedKeyId) {
          try {
            const rawKeyId = await getDecryptedSchoolPaymentSettings(req.schoolId, env);
            if (rawKeyId?.keyId) {
              maskedKeyId = maskString(rawKeyId.keyId);
            }
          } catch {
            maskedKeyId = '****';
          }
        }

        return successResponse(res, {
          isConfigured: settings.isConfigured,
          isEnabled: settings.isEnabled !== false,
          maskedKeyId,
          mode: settings.mode,
          lastTestedAt: settings.lastTestedAt,
          testResult: settings.testResult,
          webhookUrl,
          requiredEvents: ['payment.captured', 'payment.failed', 'order.paid'],
        });
      } catch (err) { next(err); }
    },

    /**
     * POST /api/v1/settings/razorpay
     * Saves Razorpay credentials encrypted with AES-256-GCM.
     * Only school_admin can access.
     */
    async saveSettings(req, res, next) {
      try {
        const schema = z.object({
          keyId: z
            .string()
            .trim()
            .regex(/^rzp_(test|live)_[A-Za-z0-9_]+$/, 'Invalid Razorpay Key ID (must start with rzp_test_ or rzp_live_)'),
          keySecret: z.string().min(1, 'Key Secret is required').trim(),
          webhookSecret: z.string().min(1, 'Webhook Secret is required').trim(),
          mode: z.enum(['test', 'live']).default('test'),
        }).strict();

        const data = schema.parse(req.body);

        // Encrypt with AES-256-GCM using ENCRYPTION_KEY
        const encryptedKeyId = encrypt(data.keyId, env.ENCRYPTION_KEY);
        const encryptedKeySecret = encrypt(data.keySecret, env.ENCRYPTION_KEY);
        const encryptedWebhookSecret = encrypt(data.webhookSecret, env.ENCRYPTION_KEY);

        const settings = await SchoolPaymentSettings.findOneAndUpdate(
          {},
          {
            $set: {
              encryptedKeyId,
              encryptedKeySecret,
              encryptedWebhookSecret,
              mode: data.mode,
              isConfigured: true,
              isEnabled: true,
              updatedBy: req.user.id,
            },
          },
          { upsert: true, new: true }
        );

        await writeAuditLog({
          action: 'school_razorpay_settings_updated',
          category: 'settings',
          userId: req.user.id,
          userName: req.user.name,
          userRole: req.user.role,
          details: { mode: data.mode, maskedKeyId: maskString(data.keyId) },
          ip: req.ip,
          requestId: req.id,
        });

        const schoolUrl = env.buildSchoolUrl(req.school.slug);
        const webhookUrl = `${schoolUrl}/api/v1/webhooks/razorpay/school/${req.school._id}`;

        return successResponse(res, {
          isConfigured: true,
          isEnabled: true,
          maskedKeyId: maskString(data.keyId),
          mode: settings.mode,
          webhookUrl,
        }, 'Payment gateway settings saved successfully');
      } catch (err) {
        if (err instanceof z.ZodError) {
          return res.status(400).json({ success: false, message: 'Validation error', errors: err.issues });
        }
        next(err);
      }
    },

    /**
     * PATCH /api/v1/settings/razorpay/toggle
     * Allows school_admin to turn online fee collection ON/OFF without deleting keys.
     */
    async toggleOnlinePayment(req, res, next) {
      try {
        const schema = z.object({ enabled: z.boolean() }).strict();
        const { enabled } = schema.parse(req.body);

        const settings = await SchoolPaymentSettings.findOne({});
        if (!settings || !settings.isConfigured) {
          throw new AppError('Configure Razorpay keys before enabling online payments.', 400);
        }

        settings.isEnabled = enabled;
        settings.updatedBy = req.user.id;
        await settings.save();

        await writeAuditLog({
          action: enabled ? 'school_online_payment_enabled' : 'school_online_payment_disabled',
          category: 'settings',
          userId: req.user.id,
          userName: req.user.name,
          userRole: req.user.role,
          details: { isEnabled: enabled },
          ip: req.ip,
          requestId: req.id,
        });

        return successResponse(
          res,
          { isEnabled: settings.isEnabled },
          enabled ? 'Online fee collection enabled for students & parents' : 'Online fee collection turned OFF'
        );
      } catch (err) {
        if (err instanceof z.ZodError) {
          return res.status(400).json({ success: false, message: 'Validation error', errors: err.issues });
        }
        next(err);
      }
    },

    /**
     * POST /api/v1/settings/razorpay/test
     * Tests school's Razorpay credentials by decrypting in memory and pinging API.
     */
    async testConnection(req, res, next) {
      try {
        const creds = await getDecryptedSchoolPaymentSettings(req.schoolId, env);

        if (!creds) {
          throw new AppError('Payment settings not configured', 400);
        }

        let testResult = '';
        if (env.isTest) {
          testResult = 'Connection successful (test environment)';
        } else {
          const result = await RazorpayService.testSchoolCredentials({
            keyId: creds.keyId,
            keySecret: creds.keySecret,
          });

          if (!result.success) {
            await SchoolPaymentSettings.updateOne(
              {},
              { $set: { testResult: `Failed: ${result.message}`, lastTestedAt: new Date() } }
            );
            return errorResponse(res, `Connection test failed: ${result.message}`, 400);
          }
          testResult = 'Connection successful';
        }

        await SchoolPaymentSettings.updateOne(
          {},
          { $set: { testResult, lastTestedAt: new Date() } }
        );

        return successResponse(res, { testResult, testedAt: new Date() }, 'Connection test successful');
      } catch (err) { next(err); }
    },
  };
}
