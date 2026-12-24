import { z } from 'zod';
import mongoose from 'mongoose';
import argon2 from 'argon2';
import School from '../models/School.js';
import User from '../models/User.js';
import RefreshToken from '../models/RefreshToken.js';
import Plan from '../models/Plan.js';
import PlatformSettings from '../models/PlatformSettings.js';
import SubscriptionPayment from '../models/SubscriptionPayment.js';
import { writeAuditLog } from '../services/auditService.js';
import { sendEmail } from '../services/emailService.js';
import { generateToken, hashToken } from '../utils/crypto.js';
import { escapeRegex, escapeHtml } from '../utils/sanitize.js';
import { successResponse, errorResponse, paginatedResponse } from '../utils/apiResponse.js';
import { AppError } from '../middleware/errorHandler.js';

export function createSchoolController(env) {
  return {
    /**
     * GET /api/v1/super-admin/schools
     */
    async list(req, res, next) {
      try {
        const schema = z.object({
          page: z.coerce.number().int().positive().default(1),
          limit: z.coerce.number().int().min(1).max(100).default(20),
          status: z.enum(['active', 'paused', 'expired', 'suspended', 'pending_payment']).optional(),
          search: z.string().max(100).optional(),
          sort: z.string().optional().default('-createdAt'),
        });

        const query = schema.parse(req.query);
        const filter = {};

        if (query.status) filter.status = query.status;
        if (query.search) {
          const safeSearch = escapeRegex(query.search);
          filter.$or = [
            { name: { $regex: safeSearch, $options: 'i' } },
            { slug: { $regex: safeSearch, $options: 'i' } },
            { adminEmail: { $regex: safeSearch, $options: 'i' } },
            { city: { $regex: safeSearch, $options: 'i' } },
          ];
        }

        const allowedSorts = {
          '-createdAt': { createdAt: -1 },
          'createdAt': { createdAt: 1 },
          'name': { name: 1 },
          '-name': { name: -1 },
          '-subscriptionEndsAt': { subscriptionEndsAt: -1 },
          'subscriptionEndsAt': { subscriptionEndsAt: 1 },
        };

        const sortObj = allowedSorts[query.sort] || { createdAt: -1 };
        const skip = (query.page - 1) * query.limit;
        const [schools, total] = await Promise.all([
          School.find(filter).sort(sortObj).skip(skip).limit(query.limit).populate('planId', 'name'),
          School.countDocuments(filter),
        ]);

        return paginatedResponse(res, schools, {
          page: query.page,
          limit: query.limit,
          total,
        });
      } catch (err) {
        if (err instanceof z.ZodError) {
          return res.status(400).json({ success: false, message: 'Validation error' });
        }
        next(err);
      }
    },

    /**
     * GET /api/v1/super-admin/schools/:id
     */
    async getById(req, res, next) {
      try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
          throw new AppError('Invalid school ID', 400);
        }
        const school = await School.findById(req.params.id).populate('planId');
        if (!school) throw new AppError('School not found', 404);

        // Get counts
        const [studentCount, teacherCount, lastAdminLogin] = await Promise.all([
          User.countDocuments({ schoolId: school._id, role: 'student', status: 'active' }).setOptions({ _skipTenantCheck: true }),
          User.countDocuments({ schoolId: school._id, role: 'teacher', status: 'active' }).setOptions({ _skipTenantCheck: true }),
          User.findOne({ schoolId: school._id, role: 'school_admin' })
            .select('lastLoginAt name email')
            .sort('-lastLoginAt')
            .setOptions({ _skipTenantCheck: true }),
        ]);

        const payments = await SubscriptionPayment.find({ schoolId: school._id })
          .sort('-createdAt')
          .limit(10);

        return successResponse(res, {
          school,
          stats: { studentCount, teacherCount, lastAdminLogin },
          recentPayments: payments,
        });
      } catch (err) {
        next(err);
      }
    },

    /**
     * POST /api/v1/super-admin/schools/:id/pause
     */
    async pause(req, res, next) {
      try {
        const schema = z.object({
          reason: z.string().min(1, 'Reason is required').max(500).trim(),
        }).strict();
        const { reason } = schema.parse(req.body);

        const school = await School.findById(req.params.id);
        if (!school) throw new AppError('School not found', 404);
        if (school.status === 'paused') throw new AppError('School is already paused', 400);

        school.status = 'paused';
        school.pausedAt = new Date();
        school.pauseReason = reason;
        await school.save();

        // Invalidate all user tokens by incrementing tokenVersion and deleting refresh tokens
        await User.updateMany(
          { schoolId: school._id },
          { $inc: { tokenVersion: 1 } }
        ).setOptions({ _skipTenantCheck: true });
        await RefreshToken.deleteMany({ schoolId: school._id });

        await writeAuditLog({
          action: 'school_paused',
          category: 'school',
          userId: req.user.id,
          userName: req.user.email,
          userRole: 'super_admin',
          targetType: 'School',
          targetId: school._id,
          targetName: school.name,
          details: { reason },
          ip: req.ip,
          requestId: req.id,
        });

        return successResponse(res, { status: school.status }, 'School paused');
      } catch (err) {
        if (err instanceof z.ZodError) {
          return res.status(400).json({ success: false, message: 'Validation error', errors: err.issues });
        }
        next(err);
      }
    },

    /**
     * POST /api/v1/super-admin/schools/:id/resume
     */
    async resume(req, res, next) {
      try {
        const school = await School.findById(req.params.id);
        if (!school) throw new AppError('School not found', 404);
        if (!['paused', 'suspended'].includes(school.status)) {
          throw new AppError('School is not paused or suspended', 400);
        }

        school.status = 'active';
        school.pausedAt = null;
        school.pauseReason = '';
        school.suspendedAt = null;
        school.suspendReason = '';
        await school.save();

        await writeAuditLog({
          action: 'school_resumed',
          category: 'school',
          userId: req.user.id,
          userName: req.user.email,
          userRole: 'super_admin',
          targetType: 'School',
          targetId: school._id,
          targetName: school.name,
          ip: req.ip,
          requestId: req.id,
        });

        return successResponse(res, { status: school.status }, 'School resumed');
      } catch (err) {
        next(err);
      }
    },

    /**
     * POST /api/v1/super-admin/schools/:id/suspend
     */
    async suspend(req, res, next) {
      try {
        const schema = z.object({
          reason: z.string().min(1, 'Reason is required').max(500).trim(),
        }).strict();
        const { reason } = schema.parse(req.body);

        const school = await School.findById(req.params.id);
        if (!school) throw new AppError('School not found', 404);
        if (school.status === 'suspended') throw new AppError('School is already suspended', 400);

        school.status = 'suspended';
        school.suspendedAt = new Date();
        school.suspendReason = reason;
        await school.save();

        // Invalidate all tokens
        await User.updateMany(
          { schoolId: school._id },
          { $inc: { tokenVersion: 1 } }
        ).setOptions({ _skipTenantCheck: true });

        await writeAuditLog({
          action: 'school_suspended',
          category: 'school',
          userId: req.user.id,
          userName: req.user.email,
          userRole: 'super_admin',
          targetType: 'School',
          targetId: school._id,
          targetName: school.name,
          details: { reason },
          ip: req.ip,
          requestId: req.id,
        });

        return successResponse(res, { status: school.status }, 'School suspended');
      } catch (err) {
        if (err instanceof z.ZodError) {
          return res.status(400).json({ success: false, message: 'Validation error', errors: err.issues });
        }
        next(err);
      }
    },

    /**
     * POST /api/v1/super-admin/schools/:id/extend
     */
    async extend(req, res, next) {
      try {
        const schema = z.object({
          days: z.number().int().min(1).max(3650),
          reason: z.string().min(1).max(500).trim(),
        }).strict();
        const { days, reason } = schema.parse(req.body);

        const school = await School.findById(req.params.id);
        if (!school) throw new AppError('School not found', 404);

        const currentEnd = school.subscriptionEndsAt || new Date();
        const newEnd = new Date(currentEnd);
        newEnd.setDate(newEnd.getDate() + days);
        school.subscriptionEndsAt = newEnd;

        // If was expired, reactivate
        if (school.status === 'expired') {
          school.status = 'active';
        }
        await school.save();

        // Record as extension payment
        await SubscriptionPayment.create({
          schoolId: school._id,
          planId: school.planId,
          type: 'extension',
          amount: 0,
          currency: 'INR',
          status: 'manual',
          manualReason: reason,
          createdBy: req.user.id,
          verifiedAt: new Date(),
        });

        await writeAuditLog({
          action: 'subscription_extended',
          category: 'payment',
          userId: req.user.id,
          userName: req.user.email,
          userRole: 'super_admin',
          targetType: 'School',
          targetId: school._id,
          targetName: school.name,
          details: { days, reason, newEnd },
          ip: req.ip,
          requestId: req.id,
        });

        return successResponse(res, {
          subscriptionEndsAt: school.subscriptionEndsAt,
          status: school.status,
        }, `Subscription extended by ${days} days`);
      } catch (err) {
        if (err instanceof z.ZodError) {
          return res.status(400).json({ success: false, message: 'Validation error', errors: err.issues });
        }
        next(err);
      }
    },

    /**
     * POST /api/v1/super-admin/schools/:id/custom-price
     */
    async customPrice(req, res, next) {
      try {
        const schema = z.object({
          price: z.number().min(0),
          reason: z.string().min(1).max(500).trim(),
        }).strict();
        const { price, reason } = schema.parse(req.body);

        const school = await School.findById(req.params.id);
        if (!school) throw new AppError('School not found', 404);

        school.customPrice = price;
        school.customPriceReason = reason;
        await school.save();

        await writeAuditLog({
          action: 'custom_price_set',
          category: 'payment',
          userId: req.user.id,
          userName: req.user.email,
          userRole: 'super_admin',
          targetType: 'School',
          targetId: school._id,
          targetName: school.name,
          details: { price, reason },
          ip: req.ip,
          requestId: req.id,
        });

        return successResponse(res, { customPrice: price }, 'Custom price set');
      } catch (err) {
        if (err instanceof z.ZodError) {
          return res.status(400).json({ success: false, message: 'Validation error', errors: err.issues });
        }
        next(err);
      }
    },

    /**
     * POST /api/v1/super-admin/schools/:id/manual-payment
     */
    async manualPayment(req, res, next) {
      try {
        const schema = z.object({
          amount: z.number().min(0),
          reference: z.string().min(1).max(200).trim(),
          reason: z.string().max(500).trim().optional().default(''),
          durationDays: z.number().int().min(1).default(365),
        }).strict();
        const data = schema.parse(req.body);

        const school = await School.findById(req.params.id);
        if (!school) throw new AppError('School not found', 404);

        // Extend subscription
        const startDate = school.status === 'active' && school.subscriptionEndsAt > new Date()
          ? school.subscriptionEndsAt
          : new Date();
        const endDate = new Date(startDate);
        endDate.setDate(endDate.getDate() + data.durationDays);

        school.subscriptionStartsAt = school.subscriptionStartsAt || new Date();
        school.subscriptionEndsAt = endDate;
        if (['expired', 'paused'].includes(school.status)) {
          school.status = 'active';
        }
        await school.save();

        const payment = await SubscriptionPayment.create({
          schoolId: school._id,
          planId: school.planId,
          type: 'manual',
          amount: data.amount,
          currency: 'INR',
          status: 'manual',
          manualReference: data.reference,
          manualReason: data.reason,
          createdBy: req.user.id,
          verifiedAt: new Date(),
        });

        await writeAuditLog({
          action: 'manual_payment_recorded',
          category: 'payment',
          userId: req.user.id,
          userName: req.user.email,
          userRole: 'super_admin',
          targetType: 'School',
          targetId: school._id,
          targetName: school.name,
          details: { amount: data.amount, reference: data.reference, durationDays: data.durationDays },
          ip: req.ip,
          requestId: req.id,
        });

        return successResponse(res, {
          payment,
          subscriptionEndsAt: school.subscriptionEndsAt,
          status: school.status,
        }, 'Manual payment recorded');
      } catch (err) {
        if (err instanceof z.ZodError) {
          return res.status(400).json({ success: false, message: 'Validation error', errors: err.issues });
        }
        next(err);
      }
    },

    /**
     * POST /api/v1/super-admin/schools/:id/reset-admin-password
     */
    async resetAdminPassword(req, res, next) {
      try {
        const school = await School.findById(req.params.id);
        if (!school) throw new AppError('School not found', 404);

        // Find the school admin
        const admin = await User.findOne({
          schoolId: school._id,
          role: 'school_admin',
        }).setOptions({ _skipTenantCheck: true });

        if (!admin) throw new AppError('School admin not found', 404);

        // Generate a one-time reset token
        const resetToken = generateToken(32);
        const resetTokenHash = hashToken(resetToken);
        const resetExpires = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours

        admin.passwordResetToken = resetTokenHash;
        admin.passwordResetExpires = resetExpires;
        admin.tokenVersion += 1; // Invalidate existing sessions
        await admin.save();
        await RefreshToken.deleteMany({ userId: admin._id });

        const resetUrl = `${env.buildSchoolUrl(school.slug)}/reset-password?token=${resetToken}`;
        const platform = await PlatformSettings.getGlobal();

        if (admin.email && platform.authEmailEnabled) {
          sendEmail({
            to: admin.email,
            subject: `Password Reset Link — ${school.name} (${env.APP_NAME})`,
            html: `
              <h2>Password Reset Request</h2>
              <p>Hello ${escapeHtml(admin.name || 'Admin')},</p>
              <p>The platform administrator has generated a one-time password reset link for <strong>${escapeHtml(school.name)}</strong>.</p>
              <p><a href="${resetUrl}" style="display:inline-block;padding:10px 18px;background:#1e3a8a;color:#fff;text-decoration:none;border-radius:6px;">Set New Password</a></p>
              <p>This link expires in 24 hours.</p>
              <hr />
              <p style="font-size:12px;color:#666;">${escapeHtml(env.APP_NAME)} — A product of ${escapeHtml(env.APP_PARENT_COMPANY)}</p>
            `,
            env,
          }).catch(() => {});
        }

        await writeAuditLog({
          action: 'admin_password_reset',
          category: 'auth',
          userId: req.user.id,
          userName: req.user.email,
          userRole: 'super_admin',
          targetType: 'User',
          targetId: admin._id,
          targetName: admin.name,
          details: { schoolName: school.name },
          ip: req.ip,
          requestId: req.id,
          schoolId: school._id,
        });

        return successResponse(res, {
          resetUrl,
          expiresAt: resetExpires,
          adminEmail: admin.email,
        }, 'Password reset link generated');
      } catch (err) {
        next(err);
      }
    },

    /**
     * PUT /api/v1/super-admin/schools/:id/notifications
     * Super Admin override for a specific school's email notification toggles.
     */
    async updateNotifications(req, res, next) {
      try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
          throw new AppError('Invalid school ID', 400);
        }
        const schema = z.object({
          absentNotificationsEnabled: z.boolean().optional(),
          feeReceiptEmailEnabled: z.boolean().optional(),
          feeReminderEnabled: z.boolean().optional(),
        }).strict();

        const data = schema.parse(req.body);
        const school = await School.findById(req.params.id);
        if (!school) throw new AppError('School not found', 404);

        Object.assign(school, data);
        await school.save();

        await writeAuditLog({
          action: 'school_notification_settings_updated',
          category: 'settings',
          userId: req.user.id,
          userName: req.user.email,
          userRole: 'super_admin',
          targetType: 'School',
          targetId: school._id,
          targetName: school.name,
          details: data,
          ip: req.ip,
          requestId: req.id,
          schoolId: school._id,
        });

        return successResponse(res, {
          id: school._id,
          absentNotificationsEnabled: school.absentNotificationsEnabled,
          feeReceiptEmailEnabled: school.feeReceiptEmailEnabled,
          feeReminderEnabled: school.feeReminderEnabled,
        }, 'School email controls updated');
      } catch (err) {
        if (err instanceof z.ZodError) {
          return res.status(400).json({ success: false, message: 'Validation error', errors: err.issues });
        }
        next(err);
      }
    },

    /**
     * POST /api/v1/super-admin/schools/:id/unlock-logo
     * Allow a school admin to re-upload/change their school logo once.
     */
    async unlockLogo(req, res, next) {
      try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
          throw new AppError('Invalid school ID', 400);
        }
        const school = await School.findById(req.params.id);
        if (!school) throw new AppError('School not found', 404);

        school.logoLocked = false;
        await school.save();

        await writeAuditLog({
          action: 'school_logo_unlocked',
          category: 'school',
          userId: req.user.id,
          userName: req.user.email,
          userRole: 'super_admin',
          targetType: 'School',
          targetId: school._id,
          targetName: school.name,
          ip: req.ip,
          requestId: req.id,
          schoolId: school._id,
        });

        return successResponse(res, { logoLocked: false }, 'School logo unlocked for 1 update');
      } catch (err) {
        next(err);
      }
    },
  };
}
