import { z } from 'zod';
import mongoose from 'mongoose';
import argon2 from 'argon2';
import School from '../models/School.js';
import User from '../models/User.js';
import RefreshToken from '../models/RefreshToken.js';
import Plan from '../models/Plan.js';
import Class from '../models/Class.js';
import AuditLog from '../models/AuditLog.js';
import PlatformSettings from '../models/PlatformSettings.js';
import SubscriptionPayment from '../models/SubscriptionPayment.js';
import SchoolPaymentSettings from '../models/SchoolPaymentSettings.js';
import FeePayment from '../models/FeePayment.js';
import { writeAuditLog } from '../services/auditService.js';
import { sendEmail } from '../services/emailService.js';
import { getDecryptedSchoolPaymentSettings } from '../services/feeService.js';
import { RazorpayService } from '../services/razorpayService.js';
import { generateToken, hashToken, encrypt, maskString } from '../utils/crypto.js';
import { escapeRegex, escapeHtml } from '../utils/sanitize.js';
import { sanitizeFormula } from '../utils/csvSanitizer.js';
import { slugSchema } from '../utils/slugValidator.js';
import { runWithTenant } from '../utils/asyncLocalStorage.js';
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

        const [
          studentCount,
          teacherCount,
          parentCount,
          classCount,
          lastAdminLogin,
          staffUsers,
          feeCollectedAgg,
          paymentSettings,
          payments,
          recentAuditLogs,
        ] = await Promise.all([
          User.countDocuments({ schoolId: school._id, role: 'student', status: 'active' }).setOptions({ _skipTenantCheck: true }),
          User.countDocuments({ schoolId: school._id, role: 'teacher', status: 'active' }).setOptions({ _skipTenantCheck: true }),
          User.countDocuments({ schoolId: school._id, role: 'parent', status: 'active' }).setOptions({ _skipTenantCheck: true }),
          Class.countDocuments({ schoolId: school._id }).setOptions({ _skipTenantCheck: true }),
          User.findOne({ schoolId: school._id, role: 'school_admin' })
            .select('lastLoginAt name email')
            .sort('-lastLoginAt')
            .setOptions({ _skipTenantCheck: true }),
          User.find({ schoolId: school._id, role: { $in: ['school_admin', 'accountant'] } })
            .select('name role loginId email mobile status lastLoginAt loginAttempts lockUntil')
            .sort('role createdAt')
            .setOptions({ _skipTenantCheck: true })
            .lean(),
          FeePayment.aggregate([
            { $match: { schoolId: school._id, status: 'captured' } },
            { $group: { _id: null, total: { $sum: '$amount' } } },
          ]).option({ _skipTenantCheck: true }),
          SchoolPaymentSettings.findOne({ schoolId: school._id }).setOptions({ _skipTenantCheck: true }),
          SubscriptionPayment.find({ schoolId: school._id }).sort('-createdAt').limit(10),
          AuditLog.find({ schoolId: school._id }).sort('-createdAt').limit(12).setOptions({ _skipTenantCheck: true }).lean(),
        ]);

        const webhookUrl = `${env.buildSchoolUrl(school.slug)}/api/v1/webhooks/razorpay/school/${school._id}`;
        let maskedKeyId = '';
        if (paymentSettings?.isConfigured && paymentSettings.encryptedKeyId) {
          try {
            const creds = await getDecryptedSchoolPaymentSettings(school._id, env);
            if (creds?.keyId) maskedKeyId = maskString(creds.keyId);
          } catch {
            maskedKeyId = '****';
          }
        }

        return successResponse(res, {
          school,
          stats: {
            studentCount,
            teacherCount,
            parentCount,
            classCount,
            totalFeesCollected: feeCollectedAgg[0]?.total || 0,
            lastAdminLogin,
          },
          razorpaySettings: {
            isConfigured: Boolean(paymentSettings?.isConfigured),
            isEnabled: paymentSettings?.isConfigured ? paymentSettings.isEnabled !== false : false,
            mode: paymentSettings?.mode || 'test',
            maskedKeyId,
            hasKeySecret: Boolean(paymentSettings?.encryptedKeySecret),
            hasWebhookSecret: Boolean(paymentSettings?.encryptedWebhookSecret),
            lastTestedAt: paymentSettings?.lastTestedAt || null,
            testResult: paymentSettings?.testResult || '',
            webhookUrl,
          },
          staffUsers: staffUsers.map((u) => ({
            ...u,
            isLocked: Boolean(u.lockUntil && new Date(u.lockUntil) > new Date()),
          })),
          recentPayments: payments,
          recentAuditLogs,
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

    /**
     * POST /api/v1/super-admin/schools
     * Manually onboard and activate a school directly (offline B2B deal / demo provisioning).
     */
    async createManualSchool(req, res, next) {
      try {
        const schema = z.object({
          name: z.string().min(2).max(150).trim(),
          slug: slugSchema,
          adminName: z.string().min(2).max(100).trim(),
          adminEmail: z.string().email().trim().toLowerCase(),
          adminMobile: z.string().min(8).max(15).trim(),
          city: z.string().max(80).trim().optional().default(''),
          state: z.string().max(80).trim().optional().default(''),
          durationDays: z.coerce.number().int().min(1).max(3650).default(365),
          amountPaid: z.coerce.number().min(0).default(0),
          reference: z.string().max(100).trim().optional().default('MANUAL-ONBOARD'),
        }).strict();

        const data = schema.parse(req.body);
        const existingSlug = await School.findOne({ slug: data.slug });
        if (existingSlug) {
          throw new AppError('This school subdomain code is already taken.', 409);
        }

        const now = new Date();
        const endsAt = new Date(now.getTime() + data.durationDays * 86400000);
        const plan = await Plan.findOne({ isActive: true });

        const school = await School.create({
          name: data.name,
          slug: data.slug,
          city: data.city,
          state: data.state,
          phone: data.adminMobile,
          email: data.adminEmail,
          adminName: data.adminName,
          adminEmail: data.adminEmail,
          adminMobile: data.adminMobile,
          status: 'active',
          planId: plan?._id,
          planPriceAtPurchase: data.amountPaid,
          subscriptionStartsAt: now,
          subscriptionEndsAt: endsAt,
        });

        await runWithTenant({ schoolId: school._id, school }, async () => {
          const randomPwdHash = await argon2.hash(generateToken(24));
          await User.create({
            schoolId: school._id,
            role: 'school_admin',
            loginId: data.adminEmail,
            email: data.adminEmail,
            name: data.adminName,
            mobile: data.adminMobile,
            passwordHash: randomPwdHash,
            mustChangePassword: false,
            status: 'active',
          });
        });

        if (data.amountPaid > 0) {
          await SubscriptionPayment.create({
            schoolId: school._id,
            schoolName: school.name,
            schoolSlug: school.slug,
            planId: plan?._id,
            amount: data.amountPaid,
            currency: 'INR',
            status: 'manual',
            mode: 'manual',
            notes: `Manual onboarding: ${data.reference}`,
            periodStart: now,
            periodEnd: endsAt,
            recordedBy: req.user.id,
            verifiedAt: now,
          });
        }

        await writeAuditLog({
          action: 'school_manual_created',
          category: 'school',
          userId: req.user.id,
          userName: req.user.email,
          userRole: 'super_admin',
          targetType: 'School',
          targetId: school._id,
          targetName: school.name,
          details: { slug: school.slug, adminEmail: data.adminEmail, durationDays: data.durationDays },
          ip: req.ip,
          requestId: req.id,
          schoolId: school._id,
        });

        return successResponse(res, school, 'School created and activated successfully', 201);
      } catch (err) {
        if (err instanceof z.ZodError) {
          return res.status(400).json({ success: false, message: 'Validation error', errors: err.issues });
        }
        next(err);
      }
    },

    /**
     * PUT /api/v1/super-admin/schools/:id/admin-email
     * Change a School Admin's OTP login Gmail and evict active admin sessions.
     */
    async updateAdminEmail(req, res, next) {
      try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
          throw new AppError('Invalid school ID', 400);
        }
        const schema = z.object({
          adminEmail: z.string().email().trim().toLowerCase(),
          reason: z.string().min(3).max(300).trim(),
        }).strict();

        const { adminEmail, reason } = schema.parse(req.body);
        const school = await School.findById(req.params.id);
        if (!school) throw new AppError('School not found', 404);

        const previousEmail = school.adminEmail;
        school.adminEmail = adminEmail;
        await school.save();

        const adminUser = await User.findOne({ schoolId: school._id, role: 'school_admin' })
          .sort('createdAt')
          .setOptions({ _skipTenantCheck: true });

        if (adminUser) {
          await User.updateOne(
            { _id: adminUser._id },
            {
              $set: { email: adminEmail, loginId: adminEmail, otpHash: null, otpExpiresAt: null },
              $inc: { tokenVersion: 1 },
            }
          ).setOptions({ _skipTenantCheck: true });
          await RefreshToken.deleteMany({ userId: adminUser._id });
        }

        await writeAuditLog({
          action: 'school_admin_email_updated',
          category: 'school',
          userId: req.user.id,
          userName: req.user.email,
          userRole: 'super_admin',
          targetType: 'School',
          targetId: school._id,
          targetName: school.name,
          details: { previousEmail, newEmail: adminEmail, reason },
          ip: req.ip,
          requestId: req.id,
          schoolId: school._id,
        });

        return successResponse(res, { id: school._id, adminEmail }, 'School Admin OTP email updated');
      } catch (err) {
        if (err instanceof z.ZodError) {
          return res.status(400).json({ success: false, message: 'Validation error', errors: err.issues });
        }
        next(err);
      }
    },

    /**
     * GET /api/v1/super-admin/schools/export/csv
     * Export formula-safe CSV directory of all schools.
     */
    async exportSchoolsCsv(req, res, next) {
      try {
        const schools = await School.find({}).sort('-createdAt').lean();
        const header = ['School Name', 'Subdomain', 'Status', 'Admin Email', 'Phone', 'City', 'Subscription Ends', 'Price'].join(',');
        const rows = schools.map((s) =>
          [
            s.name,
            s.slug,
            s.status,
            s.adminEmail || s.email || '',
            s.phone || '',
            s.city || '',
            s.subscriptionEndsAt ? new Date(s.subscriptionEndsAt).toISOString().slice(0, 10) : '',
            s.customPrice ?? s.planPriceAtPurchase ?? '',
          ]
            .map((v) => `"${String(sanitizeFormula(String(v ?? ''))).replace(/"/g, '""')}"`)
            .join(',')
        );

        const csv = [header, ...rows].join('\n');
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', 'attachment; filename="shikshio-schools-export.csv"');
        return res.send(csv);
      } catch (err) {
        next(err);
      }
    },

    /**
     * PUT /api/v1/super-admin/schools/:id/profile
     * Remote support: Super Admin edits school profile, contact & attendance settings.
     */
    async updateProfile(req, res, next) {
      try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
          throw new AppError('Invalid school ID', 400);
        }
        const schema = z.object({
          name: z.string().min(2).max(150).trim().optional(),
          address: z.string().max(300).trim().optional(),
          city: z.string().max(80).trim().optional(),
          state: z.string().max(80).trim().optional(),
          pincode: z.string().max(15).trim().optional(),
          phone: z.string().max(25).trim().optional(),
          email: z.string().email().trim().toLowerCase().or(z.literal('')).optional(),
          gstNumber: z.string().max(30).trim().optional(),
          adminName: z.string().min(2).max(100).trim().optional(),
          adminMobile: z.string().max(20).trim().optional(),
          attendanceLockDays: z.coerce.number().int().min(1).max(90).optional(),
        }).strict();

        const data = schema.parse(req.body);
        const school = await School.findById(req.params.id);
        if (!school) throw new AppError('School not found', 404);

        Object.assign(school, data);
        await school.save();

        await writeAuditLog({
          action: 'super_admin_school_profile_updated',
          category: 'school',
          userId: req.user.id,
          userName: req.user.email,
          userRole: 'super_admin',
          targetType: 'School',
          targetId: school._id,
          targetName: school.name,
          details: Object.keys(data),
          ip: req.ip,
          requestId: req.id,
          schoolId: school._id,
        });

        return successResponse(res, school, 'School profile updated');
      } catch (err) {
        if (err instanceof z.ZodError) {
          return res.status(400).json({ success: false, message: 'Validation error', errors: err.issues });
        }
        next(err);
      }
    },

    /**
     * PUT /api/v1/super-admin/schools/:id/razorpay
     * Remote support: Super Admin configures or fixes a school's own Razorpay fee gateway.
     */
    async updateRazorpay(req, res, next) {
      try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
          throw new AppError('Invalid school ID', 400);
        }
        const schema = z.object({
          keyId: z
            .string()
            .trim()
            .regex(/^rzp_(test|live)_[A-Za-z0-9_]+$/, 'Invalid Razorpay Key ID (must start with rzp_test_ or rzp_live_)'),
          keySecret: z.string().trim().optional().default(''),
          webhookSecret: z.string().trim().optional().default(''),
          mode: z.enum(['test', 'live']).default('test'),
          isEnabled: z.boolean().optional().default(true),
        }).strict();

        const data = schema.parse(req.body);
        const school = await School.findById(req.params.id);
        if (!school) throw new AppError('School not found', 404);

        const existing = await SchoolPaymentSettings.findOne({ schoolId: school._id }).setOptions({ _skipTenantCheck: true });
        if (!existing && (!data.keySecret || !data.webhookSecret)) {
          throw new AppError('Key Secret and Webhook Secret are required when configuring Razorpay for the first time', 400);
        }

        const updatePayload = {
          encryptedKeyId: encrypt(data.keyId, env.ENCRYPTION_KEY),
          mode: data.mode,
          isConfigured: true,
          isEnabled: data.isEnabled,
          updatedBy: req.user.id,
        };
        if (data.keySecret) {
          updatePayload.encryptedKeySecret = encrypt(data.keySecret, env.ENCRYPTION_KEY);
        }
        if (data.webhookSecret) {
          updatePayload.encryptedWebhookSecret = encrypt(data.webhookSecret, env.ENCRYPTION_KEY);
        }

        await runWithTenant({ schoolId: school._id }, async () => {
          await SchoolPaymentSettings.findOneAndUpdate(
            { schoolId: school._id },
            { $set: updatePayload },
            { upsert: true, new: true }
          );
        });

        await writeAuditLog({
          action: 'super_admin_school_razorpay_updated',
          category: 'settings',
          userId: req.user.id,
          userName: req.user.email,
          userRole: 'super_admin',
          targetType: 'School',
          targetId: school._id,
          targetName: school.name,
          details: { mode: data.mode, isEnabled: data.isEnabled, maskedKeyId: maskString(data.keyId) },
          ip: req.ip,
          requestId: req.id,
          schoolId: school._id,
        });

        return successResponse(res, {
          isConfigured: true,
          isEnabled: data.isEnabled,
          mode: data.mode,
          maskedKeyId: maskString(data.keyId),
        }, 'School Razorpay gateway updated by Super Admin');
      } catch (err) {
        if (err instanceof z.ZodError) {
          return res.status(400).json({ success: false, message: 'Validation error', errors: err.issues });
        }
        next(err);
      }
    },

    /**
     * PATCH /api/v1/super-admin/schools/:id/razorpay/toggle
     * Remote support: Super Admin turns a school's online fee gateway ON or OFF.
     */
    async toggleRazorpay(req, res, next) {
      try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
          throw new AppError('Invalid school ID', 400);
        }
        const { enabled } = z.object({ enabled: z.boolean() }).strict().parse(req.body);
        const school = await School.findById(req.params.id);
        if (!school) throw new AppError('School not found', 404);

        const settings = await SchoolPaymentSettings.findOne({ schoolId: school._id }).setOptions({ _skipTenantCheck: true });
        if (!settings || !settings.isConfigured) {
          throw new AppError('Configure school Razorpay keys before toggling online payments', 400);
        }

        await SchoolPaymentSettings.updateOne(
          { _id: settings._id },
          { $set: { isEnabled: enabled, updatedBy: req.user.id } }
        ).setOptions({ _skipTenantCheck: true });

        await writeAuditLog({
          action: enabled ? 'super_admin_school_online_pay_enabled' : 'super_admin_school_online_pay_disabled',
          category: 'settings',
          userId: req.user.id,
          userName: req.user.email,
          userRole: 'super_admin',
          targetType: 'School',
          targetId: school._id,
          targetName: school.name,
          details: { isEnabled: enabled },
          ip: req.ip,
          requestId: req.id,
          schoolId: school._id,
        });

        return successResponse(res, { isEnabled: enabled }, `Online fee payment ${enabled ? 'enabled' : 'paused'} for ${school.name}`);
      } catch (err) {
        if (err instanceof z.ZodError) {
          return res.status(400).json({ success: false, message: 'Validation error', errors: err.issues });
        }
        next(err);
      }
    },

    /**
     * POST /api/v1/super-admin/schools/:id/razorpay/test
     * Remote support: Super Admin tests a school's configured Razorpay keys.
     */
    async testRazorpay(req, res, next) {
      try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
          throw new AppError('Invalid school ID', 400);
        }
        const school = await School.findById(req.params.id);
        if (!school) throw new AppError('School not found', 404);

        const creds = await getDecryptedSchoolPaymentSettings(school._id, env);
        if (!creds) throw new AppError('School Razorpay credentials are not configured yet', 400);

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
              { schoolId: school._id },
              { $set: { testResult: `Failed: ${result.message}`, lastTestedAt: new Date() } }
            ).setOptions({ _skipTenantCheck: true });
            return errorResponse(res, `Connection test failed: ${result.message}`, 400);
          }
          testResult = 'Connection successful';
        }

        await SchoolPaymentSettings.updateOne(
          { schoolId: school._id },
          { $set: { testResult, lastTestedAt: new Date() } }
        ).setOptions({ _skipTenantCheck: true });

        return successResponse(res, { testResult, testedAt: new Date() }, testResult);
      } catch (err) {
        next(err);
      }
    },

    /**
     * POST /api/v1/super-admin/schools/:id/unlock-users
     * Remote support: Unlock locked school accounts or force session reset.
     */
    async unlockUsers(req, res, next) {
      try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
          throw new AppError('Invalid school ID', 400);
        }
        const { userId, forceLogoutAll } = z.object({
          userId: z.string().regex(/^[0-9a-fA-F]{24}$/).optional(),
          forceLogoutAll: z.boolean().optional().default(false),
        }).strict().parse(req.body || {});

        const school = await School.findById(req.params.id);
        if (!school) throw new AppError('School not found', 404);

        const filter = { schoolId: school._id };
        if (userId) filter._id = userId;

        const updateOp = { $set: { loginAttempts: 0, lockUntil: null } };
        if (forceLogoutAll) {
          updateOp.$inc = { tokenVersion: 1 };
        }

        const result = await User.updateMany(filter, updateOp).setOptions({ _skipTenantCheck: true });
        if (forceLogoutAll) {
          await RefreshToken.deleteMany(userId ? { schoolId: school._id, userId } : { schoolId: school._id });
        }

        await writeAuditLog({
          action: forceLogoutAll ? 'super_admin_school_sessions_reset' : 'super_admin_school_users_unlocked',
          category: 'auth',
          userId: req.user.id,
          userName: req.user.email,
          userRole: 'super_admin',
          targetType: 'School',
          targetId: school._id,
          targetName: school.name,
          details: { modifiedCount: result.modifiedCount || 0, forceLogoutAll },
          ip: req.ip,
          requestId: req.id,
          schoolId: school._id,
        });

        return successResponse(
          res,
          { modifiedCount: result.modifiedCount || 0 },
          forceLogoutAll ? 'Accounts unlocked & active sessions reset' : 'Locked accounts unlocked'
        );
      } catch (err) {
        if (err instanceof z.ZodError) {
          return res.status(400).json({ success: false, message: 'Validation error', errors: err.issues });
        }
        next(err);
      }
    },
  };
}
