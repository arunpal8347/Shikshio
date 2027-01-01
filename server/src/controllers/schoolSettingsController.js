import { z } from 'zod';
import School from '../models/School.js';
import PlatformSettings from '../models/PlatformSettings.js';
import { uploadTenantImage } from '../services/mediaService.js';
import { writeAuditLog } from '../services/auditService.js';
import { isSafeHttpUrl } from '../utils/sanitize.js';
import { successResponse } from '../utils/apiResponse.js';
import { AppError } from '../middleware/errorHandler.js';

export function createSchoolSettingsController(env) {
  return {
    /**
     * GET /api/v1/settings/school
     */
    async getSettings(req, res, next) {
      try {
        const school = await School.findById(req.schoolId);
        if (!school) throw new AppError('School not found', 404);

        return successResponse(res, {
          id: school._id,
          name: school.name,
          slug: school.slug,
          address: school.address,
          city: school.city,
          state: school.state,
          pincode: school.pincode,
          phone: school.phone,
          email: school.email,
          logo: school.logo,
          logoLocked: Boolean(school.logoLocked),
          logoUpdateCount: school.logoUpdateCount || 0,
          website: school.website,
          attendanceLockDays: school.attendanceLockDays,
          absentNotificationsEnabled: school.absentNotificationsEnabled,
          feeReceiptEmailEnabled: school.feeReceiptEmailEnabled,
          feeReminderEnabled: school.feeReminderEnabled,
          status: school.status,
          subscriptionEndsAt: school.subscriptionEndsAt,
        });
      } catch (err) { next(err); }
    },

    /**
     * PUT /api/v1/settings/school
     */
    async updateSettings(req, res, next) {
      try {
        const schema = z.object({
          name: z.string().min(1).max(100).trim().optional(),
          address: z.string().max(250).trim().optional(),
          city: z.string().max(100).trim().optional(),
          state: z.string().max(100).trim().optional(),
          pincode: z.string().max(20).trim().optional(),
          phone: z.string().max(20).trim().optional(),
          email: z.string().email().or(z.literal('')).optional(),
          website: z.string().refine(isSafeHttpUrl, 'Website must use http:// or https://').or(z.literal('')).optional(),
          attendanceLockDays: z.number().int().min(1).max(90).optional(),
          absentNotificationsEnabled: z.boolean().optional(),
          feeReceiptEmailEnabled: z.boolean().optional(),
          feeReminderEnabled: z.boolean().optional(),
        }).strict();

        const data = schema.parse(req.body);
        const platform = await PlatformSettings.getGlobal();
        if (data.absentNotificationsEnabled === true && !platform.absentEmailEnabled) {
          throw new AppError('Absent attendance emails are disabled globally by the platform administrator', 403);
        }
        if (data.feeReceiptEmailEnabled === true && !platform.feeReceiptEmailEnabled) {
          throw new AppError('Fee receipt emails are disabled globally by the platform administrator', 403);
        }
        if (data.feeReminderEnabled === true && !platform.feeReminderEmailEnabled) {
          throw new AppError('Fee reminder emails are disabled globally by the platform administrator', 403);
        }

        const school = await School.findById(req.schoolId);
        if (!school) throw new AppError('School not found', 404);

        Object.assign(school, data);
        await school.save();

        await writeAuditLog({
          action: 'school_settings_updated',
          category: 'settings',
          userId: req.user.id,
          userName: req.user.name,
          userRole: req.user.role,
          targetType: 'School',
          targetId: school._id,
          targetName: school.name,
          details: { updatedFields: Object.keys(data) },
          ip: req.ip,
          requestId: req.id,
          schoolId: req.schoolId,
        });

        return successResponse(res, {
          id: school._id,
          name: school.name,
          slug: school.slug,
          address: school.address,
          city: school.city,
          state: school.state,
          pincode: school.pincode,
          phone: school.phone,
          email: school.email,
          website: school.website,
          attendanceLockDays: school.attendanceLockDays,
          absentNotificationsEnabled: school.absentNotificationsEnabled,
          feeReceiptEmailEnabled: school.feeReceiptEmailEnabled,
          feeReminderEnabled: school.feeReminderEnabled,
        }, 'School settings updated successfully');
      } catch (err) {
        if (err instanceof z.ZodError) return res.status(400).json({ success: false, message: 'Validation error', errors: err.issues });
        next(err);
      }
    },

    /**
     * POST /api/v1/settings/school/logo
     * Upload school logo (tenant-isolated). Locked after upload so school admin
     * cannot change repeatedly unless unlocked by platform Super Admin.
     */
    async uploadLogo(req, res, next) {
      try {
        const school = await School.findById(req.schoolId);
        if (!school) throw new AppError('School not found', 404);

        if (school.logoLocked) {
          throw new AppError(
            'School logo is locked after upload. Please request the platform Super Admin to unlock logo changes.',
            403
          );
        }

        if (!req.file?.buffer) {
          throw new AppError('Logo image file is required', 400);
        }

        const uploaded = await uploadTenantImage({
          buffer: req.file.buffer,
          schoolId: school._id,
          folder: 'logos',
          oldPublicId: school.logoPublicId,
          env,
        });

        school.logo = uploaded.url;
        school.logoPublicId = uploaded.publicId;
        school.logoUpdateCount = (school.logoUpdateCount || 0) + 1;
        school.logoLocked = true;
        await school.save();

        await writeAuditLog({
          action: 'school_logo_uploaded',
          category: 'settings',
          userId: req.user.id,
          userName: req.user.name,
          userRole: req.user.role,
          targetType: 'School',
          targetId: school._id,
          targetName: school.name,
          details: { logoUpdateCount: school.logoUpdateCount },
          ip: req.ip,
          requestId: req.id,
          schoolId: school._id,
        });

        return successResponse(res, {
          logo: school.logo,
          logoLocked: school.logoLocked,
          logoUpdateCount: school.logoUpdateCount,
        }, 'School logo uploaded successfully');
      } catch (err) {
        next(err);
      }
    },
  };
}
