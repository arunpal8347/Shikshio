import { z } from 'zod';
import argon2 from 'argon2';
import User from '../models/User.js';
import RefreshToken from '../models/RefreshToken.js';
import PlatformSettings from '../models/PlatformSettings.js';
import { AuthService } from '../services/authService.js';
import { writeAuditLog } from '../services/auditService.js';
import { sendEmail, hasHttpEmailProvider } from '../services/emailService.js';
import {
  assertOtpEmailNotBlocked,
  recordInvalidOtpEmailAttempt,
  clearInvalidOtpEmailAttempts,
} from '../services/otpGuardService.js';
import logger from '../config/logger.js';
import { generateToken, hashToken } from '../utils/crypto.js';
import { escapeHtml } from '../utils/sanitize.js';
import { successResponse, errorResponse } from '../utils/apiResponse.js';
import { AppError } from '../middleware/errorHandler.js';

export function createAuthController(env) {
  const authService = new AuthService(env);

  return {
    /**
     * POST /api/v1/auth/login
     * Body: { loginId, password, role }
     */
    async login(req, res, next) {
      try {
        const schema = z.object({
          loginId: z.string().min(1, 'Login ID is required').trim(),
          password: z.string().min(1, 'Password is required'),
          role: z.enum(['school_admin', 'accountant', 'teacher', 'student', 'parent']),
        }).strict();

        const data = schema.parse(req.body);

        if (data.role === 'school_admin') {
          throw new AppError('School Admin password login is disabled. Please log in via 6-digit Gmail OTP.', 403);
        }

        // Must be on a school subdomain
        if (req.tenantType !== 'school' || !req.schoolId) {
          throw new AppError('Invalid login endpoint', 400);
        }

        // For expired schools, only school_admin can log in
        if (req.schoolExpired && data.role !== 'school_admin') {
          return res.status(402).json({
            success: false,
            message: 'School subscription has expired.',
            schoolStatus: 'expired',
          });
        }

        const result = await authService.loginSchoolUser(
          data.loginId,
          data.password,
          data.role,
          req.schoolId,
          { ip: req.ip, userAgent: req.headers['user-agent'] || '' }
        );

        await writeAuditLog({
          action: 'login',
          category: 'auth',
          userId: result.user.id,
          userName: result.user.name,
          userRole: data.role,
          ip: req.ip,
          userAgent: req.headers['user-agent'] || '',
          requestId: req.id,
          schoolId: req.schoolId,
        });

        return successResponse(res, {
          accessToken: result.accessToken,
          refreshToken: result.refreshToken,
          user: result.user,
        }, 'Login successful');
      } catch (err) {
        if (err instanceof z.ZodError) {
          return res.status(400).json({
            success: false,
            message: 'Validation error',
            errors: err.issues.map((i) => ({ field: i.path.join('.'), message: i.message })),
          });
        }
        if (err.isOperational) {
          // Log failed login
          await writeAuditLog({
            action: 'login_failed',
            category: 'auth',
            details: { loginId: req.body?.loginId, role: req.body?.role, reason: err.message },
            ip: req.ip,
            userAgent: req.headers['user-agent'] || '',
            requestId: req.id,
            schoolId: req.schoolId,
          }).catch(() => {});
          return errorResponse(res, err.message, err.statusCode);
        }
        next(err);
      }
    },

    /**
     * POST /api/v1/auth/refresh
     * Body: { refreshToken }
     */
    async refresh(req, res, next) {
      try {
        const schema = z.object({
          refreshToken: z.string().min(1, 'Refresh token is required'),
        }).strict();

        const data = schema.parse(req.body);

        const result = await authService.refresh(data.refreshToken, {
          ip: req.ip,
          userAgent: req.headers['user-agent'] || '',
          expectedAudience: 'school',
          expectedSchoolId: req.schoolId || null,
          schoolExpired: Boolean(req.schoolExpired),
        });

        return successResponse(res, {
          accessToken: result.accessToken,
          refreshToken: result.refreshToken,
          user: result.user,
        }, 'Token refreshed');
      } catch (err) {
        if (err instanceof z.ZodError) {
          return res.status(400).json({ success: false, message: 'Validation error' });
        }
        if (err.isOperational) {
          return errorResponse(res, err.message, err.statusCode);
        }
        next(err);
      }
    },

    /**
     * POST /api/v1/auth/logout
     * Body: { refreshToken }
     */
    async logout(req, res, next) {
      try {
        const { refreshToken } = req.body || {};
        if (refreshToken) {
          await authService.logout(refreshToken);
        }

        await writeAuditLog({
          action: 'logout',
          category: 'auth',
          userId: req.user?.id,
          userName: req.user?.name || '',
          userRole: req.user?.role || '',
          ip: req.ip,
          requestId: req.id,
          schoolId: req.user?.schoolId,
        }).catch(() => {});

        return successResponse(res, null, 'Logged out successfully');
      } catch (err) {
        next(err);
      }
    },

    /**
     * POST /api/v1/auth/logout-all
     * Revokes all refresh tokens for the authenticated user.
     */
    async logoutAll(req, res, next) {
      try {
        await authService.logoutAll(req.user.id);

        await writeAuditLog({
          action: 'logout_all',
          category: 'auth',
          userId: req.user.id,
          userName: req.user.name || '',
          userRole: req.user.role,
          ip: req.ip,
          requestId: req.id,
          schoolId: req.user.schoolId,
        }).catch(() => {});

        return successResponse(res, null, 'All sessions revoked');
      } catch (err) {
        next(err);
      }
    },

    /**
     * POST /api/v1/auth/change-password
     * Body: { oldPassword, newPassword }
     * Works for both regular and restricted (must-change) tokens.
     */
    async changePassword(req, res, next) {
      try {
        const schema = z.object({
          oldPassword: z.string().min(1, 'Current password is required'),
          newPassword: z.string()
            .min(8, 'New password must be at least 8 characters')
            .regex(/[a-zA-Z]/, 'Must contain at least one letter')
            .regex(/[0-9]/, 'Must contain at least one digit'),
        }).strict();

        const data = schema.parse(req.body);

        const audience = req.user.role === 'super_admin' ? 'super_admin' : 'school';

        await authService.changePassword(req.user.id, data.oldPassword, data.newPassword, {
          audience,
        });

        await writeAuditLog({
          action: 'password_changed',
          category: 'auth',
          userId: req.user.id,
          userName: req.user.name || '',
          userRole: req.user.role,
          ip: req.ip,
          requestId: req.id,
          schoolId: req.user.schoolId,
        }).catch(() => {});

        return successResponse(res, null, 'Password changed successfully. Please log in again.');
      } catch (err) {
        if (err instanceof z.ZodError) {
          return res.status(400).json({
            success: false,
            message: 'Validation error',
            errors: err.issues.map((i) => ({ field: i.path.join('.'), message: i.message })),
          });
        }
        if (err.isOperational) {
          return errorResponse(res, err.message, err.statusCode);
        }
        next(err);
      }
    },

    /**
     * GET /api/v1/auth/school-status
     * Public endpoint for school subdomain branding & status.
     */
    async schoolStatus(req, res) {
      return successResponse(res, {
        appName: env.APP_NAME,
        parentCompany: env.APP_PARENT_COMPANY,
        parentUrl: env.APP_PARENT_URL,
        supportEmail: env.APP_SUPPORT_EMAIL,
        tenantType: req.tenantType,
        school: req.school
          ? {
              id: req.school._id,
              name: req.school.name,
              slug: req.school.slug,
              logo: req.school.logo,
              status: req.school.status,
            }
          : null,
      });
    },

    /**
     * POST /api/v1/auth/forgot-password
     * Self-service email reset for school_admin only. Always returns generic success.
     */
    async forgotPassword(req, res, next) {
      try {
        const schema = z.object({
          email: z.string().email().trim().toLowerCase(),
        }).strict();
        const { email } = schema.parse(req.body);

        if (req.tenantType === 'school' && req.schoolId) {
          // Only non-admin password-based roles may request password reset (school_admin uses OTP only)
          const targetUser = await User.findOne({
            schoolId: req.schoolId,
            role: { $ne: 'school_admin' },
            email,
            status: 'active',
          }).setOptions({ _skipTenantCheck: true });

          if (targetUser) {
            const rawToken = generateToken(32);
            targetUser.passwordResetToken = hashToken(rawToken);
            targetUser.passwordResetExpires = new Date(Date.now() + 60 * 60 * 1000); // 1 hour
            await targetUser.save();

            const resetUrl = `${env.buildSchoolUrl(req.school.slug)}/reset-password?token=${rawToken}`;
            const platform = await PlatformSettings.getGlobal();
            if (platform.authEmailEnabled) {
              sendEmail({
                to: targetUser.email,
                subject: `Reset Your ${escapeHtml(env.APP_NAME)} Password`,
                html: `
                  <p>Dear ${escapeHtml(targetUser.name)},</p>
                  <p>Click the link below to reset your password for <strong>${escapeHtml(req.school.name)}</strong>. This link expires in 1 hour.</p>
                  <p><a href="${resetUrl}">${resetUrl}</a></p>
                  <p>— ${escapeHtml(env.APP_NAME)} (A product of ${escapeHtml(env.APP_PARENT_COMPANY)})</p>
                `,
                env,
              }).catch(() => {});
            }

            await writeAuditLog({
              action: 'forgot_password_requested',
              category: 'auth',
              userId: targetUser._id,
              userName: targetUser.name,
              userRole: targetUser.role,
              ip: req.ip,
              requestId: req.id,
              schoolId: req.schoolId,
            }).catch(() => {});
          }
        }

        return successResponse(
          res,
          null,
          'If an admin account exists with this email, a password reset link has been sent.'
        );
      } catch (err) {
        if (err instanceof z.ZodError) {
          return res.status(400).json({ success: false, message: 'Validation error' });
        }
        next(err);
      }
    },

    /**
     * POST /api/v1/auth/reset-password
     * Completes password reset/initial setup using single-use token.
     */
    async resetPassword(req, res, next) {
      try {
        const schema = z.object({
          token: z.string().min(10),
          newPassword: z.string()
            .min(8, 'New password must be at least 8 characters')
            .regex(/[a-zA-Z]/, 'Must contain at least one letter')
            .regex(/[0-9]/, 'Must contain at least one digit'),
        }).strict();

        const { token, newPassword } = schema.parse(req.body);
        if (req.tenantType !== 'school' || !req.schoolId) {
          throw new AppError('Invalid school context', 400);
        }

        const tokenHash = hashToken(token);
        const newHash = await argon2.hash(newPassword);
        // Atomic single-use token consumption; exclude school_admin (OTP-only)
        const user = await User.findOneAndUpdate(
          {
            schoolId: req.schoolId,
            role: { $ne: 'school_admin' },
            passwordResetToken: tokenHash,
            passwordResetExpires: { $gt: new Date() },
          },
          {
            $set: {
              passwordHash: newHash,
              mustChangePassword: false,
              defaultPasswordExpiresAt: null,
              passwordResetToken: null,
              passwordResetExpires: null,
            },
            $inc: { tokenVersion: 1 },
          },
          { new: true }
        ).setOptions({ _skipTenantCheck: true });

        if (!user) {
          throw new AppError('Reset link is invalid or has expired', 400);
        }

        await RefreshToken.deleteMany({ userId: user._id });

        await writeAuditLog({
          action: 'password_reset_completed',
          category: 'auth',
          userId: user._id,
          userName: user.name,
          userRole: user.role,
          ip: req.ip,
          requestId: req.id,
          schoolId: req.schoolId,
        }).catch(() => {});

        return successResponse(res, null, 'Password has been set successfully. You may now log in.');
      } catch (err) {
        if (err instanceof z.ZodError) {
          return res.status(400).json({
            success: false,
            message: 'Validation error',
            errors: err.issues.map((i) => ({ field: i.path.join('.'), message: i.message })),
          });
        }
        next(err);
      }
    },

    /**
     * POST /api/v1/auth/admin-otp/request
     * Sends a 6-digit login OTP via configured Gmail SMTP ONLY for school_admin.
     */
    async requestAdminOtp(req, res, next) {
      try {
        const schema = z.object({
          email: z.string().email().trim().toLowerCase(),
        }).strict();
        const { email } = schema.parse(req.body);

        if (req.tenantType !== 'school' || !req.schoolId) {
          throw new AppError('Invalid school context', 400);
        }

        await assertOtpEmailNotBlocked('school_admin', req);

        if (['paused', 'suspended'].includes(req.school?.status)) {
          throw new AppError('This school account is currently unavailable.', 403);
        }

        const otpResult = await authService.requestSchoolAdminOtp(email, req.schoolId);
        if (!otpResult) {
          await recordInvalidOtpEmailAttempt('school_admin', req);
        }

        await clearInvalidOtpEmailAttempts('school_admin', req);

        const recipient = otpResult.user.email || otpResult.user.loginId;
        let mailError = null;
        const safeMailPromise = sendEmail({
          to: recipient,
          subject: `${escapeHtml(env.APP_NAME)} — Your 6-Digit School Admin Login OTP`,
          html: `
            <h2>${escapeHtml(env.APP_NAME)} Verification</h2>
            <p>Hello <strong>${escapeHtml(otpResult.user.name)}</strong>,</p>
            <p>Your 6-digit login OTP for <strong>${escapeHtml(req.school?.name || 'your school')}</strong> is:</p>
            <div style="font-size:28px;font-weight:bold;letter-spacing:6px;padding:12px 18px;background:#eff6ff;color:#1e3a8a;border-radius:8px;display:inline-block;">
              ${otpResult.otp}
            </div>
            <p>This OTP expires in <strong>1 minute (60 seconds)</strong>. Do not share it with anyone.</p>
          `,
          env,
        }).catch((err) => {
          mailError = err;
          logger.error({ err: err.message, recipient }, 'Admin OTP email delivery failed');
        });

        if (env.isTest || hasHttpEmailProvider(env)) {
          await safeMailPromise;
          if (mailError) {
            throw new AppError(`Failed to send OTP email: ${mailError.message}`, 502);
          }
        } else {
          await Promise.race([
            safeMailPromise,
            new Promise((resolve) => setTimeout(resolve, 4000)),
          ]);
          if (mailError) {
            throw new AppError(`Failed to send OTP email: ${mailError.message}`, 502);
          }
        }

        return successResponse(
          res,
          { expiresInSeconds: 60, resendCooldownSeconds: 60 },
          '6-digit OTP sent to your School Admin email. Valid for 1 minute.'
        );
      } catch (err) {
        if (err instanceof z.ZodError) {
          return res.status(400).json({
            success: false,
            message: 'Validation error',
            errors: err.issues.map((i) => ({ field: i.path.join('.'), message: i.message })),
          });
        }
        if (err.isOperational) {
          return errorResponse(res, err.message, err.statusCode);
        }
        next(err);
      }
    },

    /**
     * POST /api/v1/auth/admin-otp/verify
     * Verifies 6-digit School Admin OTP and issues JWT session.
     */
    async verifyAdminOtp(req, res, next) {
      try {
        const schema = z.object({
          email: z.string().email().trim().toLowerCase(),
          otp: z.string().regex(/^\d{6}$/, 'OTP must be a 6-digit code'),
        }).strict();
        const { email, otp } = schema.parse(req.body);

        if (req.tenantType !== 'school' || !req.schoolId) {
          throw new AppError('Invalid school context', 400);
        }
        if (['paused', 'suspended'].includes(req.school?.status)) {
          throw new AppError('This school account is currently unavailable.', 403);
        }

        const result = await authService.verifySchoolAdminOtp(email, otp, req.schoolId, {
          ip: req.ip,
          userAgent: req.headers['user-agent'] || '',
        });

        await writeAuditLog({
          action: 'school_admin_otp_login',
          category: 'auth',
          userId: result.user.id,
          userName: result.user.name,
          userRole: 'school_admin',
          ip: req.ip,
          userAgent: req.headers['user-agent'] || '',
          requestId: req.id,
          schoolId: req.schoolId,
        }).catch(() => {});

        return successResponse(res, {
          accessToken: result.accessToken,
          refreshToken: result.refreshToken,
          user: result.user,
          school: {
            id: req.school._id,
            name: req.school.name,
            slug: req.school.slug,
            status: req.school.status,
          },
        }, 'OTP verified and logged in');
      } catch (err) {
        if (err instanceof z.ZodError) {
          return res.status(400).json({
            success: false,
            message: 'Validation error',
            errors: err.issues.map((i) => ({ field: i.path.join('.'), message: i.message })),
          });
        }
        if (err.isOperational) {
          return errorResponse(res, err.message, err.statusCode);
        }
        next(err);
      }
    },
  };
}
