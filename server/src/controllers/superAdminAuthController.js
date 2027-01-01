import { z } from 'zod';
import { AuthService } from '../services/authService.js';
import { writeAuditLog } from '../services/auditService.js';
import { sendEmail, hasHttpEmailProvider } from '../services/emailService.js';
import {
  assertOtpEmailNotBlocked,
  recordInvalidOtpEmailAttempt,
  clearInvalidOtpEmailAttempts,
} from '../services/otpGuardService.js';
import logger from '../config/logger.js';
import { successResponse, errorResponse } from '../utils/apiResponse.js';

export function createSuperAdminAuthController(env) {
  const authService = new AuthService(env);

  return {
    /**
     * POST /api/v1/super-admin/auth/otp/request
     * Passwordless 6-digit OTP login (only allowed login method for Super Admin).
     */
    async requestOtp(req, res, next) {
      try {
        const schema = z.object({
          email: z.string().email().trim().toLowerCase(),
        }).strict();
        const { email } = schema.parse(req.body);

        await assertOtpEmailNotBlocked('super_admin', req);

        const otpResult = await authService.requestSuperAdminOtp(email);
        if (!otpResult) {
          await recordInvalidOtpEmailAttempt('super_admin', req);
        }

        await clearInvalidOtpEmailAttempts('super_admin', req);

        let mailError = null;
        const safeMailPromise = sendEmail({
          to: otpResult.admin.email,
          subject: `${env.APP_NAME} — Super Admin 6-Digit Security OTP`,
          html: `
            <h2>${env.APP_NAME} Super Admin Login</h2>
            <p>Your 6-digit login verification OTP is:</p>
            <div style="font-size:28px;font-weight:bold;letter-spacing:6px;padding:12px 18px;background:#eff6ff;color:#1e3a8a;border-radius:8px;display:inline-block;">
              ${otpResult.otp}
            </div>
            <p>Valid for <strong>1 minute (60 seconds)</strong>. Max 5 resends allowed per 15 minutes.</p>
          `,
          env,
        }).catch((err) => {
          mailError = err;
          logger.error({ err: err.message, to: otpResult.admin.email }, 'Super Admin OTP email delivery failed');
        });

        if (env.isTest || hasHttpEmailProvider(env)) {
          await safeMailPromise;
          if (mailError) {
            const e = new Error(`Failed to send OTP email: ${mailError.message}`);
            e.isOperational = true;
            e.statusCode = 502;
            throw e;
          }
        } else {
          await Promise.race([
            safeMailPromise,
            new Promise((resolve) => setTimeout(resolve, 4000)),
          ]);
          if (mailError) {
            const e = new Error(`Failed to send OTP email: ${mailError.message}`);
            e.isOperational = true;
            e.statusCode = 502;
            throw e;
          }
        }

        return successResponse(
          res,
          { expiresInSeconds: 60, resendCooldownSeconds: 60 },
          '6-digit security OTP sent to Super Admin email.'
        );
      } catch (err) {
        if (err instanceof z.ZodError) {
          return res.status(400).json({ success: false, message: 'Validation error', errors: err.issues });
        }
        if (err.isOperational) {
          return errorResponse(res, err.message, err.statusCode);
        }
        next(err);
      }
    },

    /**
     * POST /api/v1/super-admin/auth/otp/verify
     */
    async verifyOtp(req, res, next) {
      try {
        const schema = z.object({
          email: z.string().email().trim().toLowerCase(),
          otp: z.string().regex(/^\d{6}$/, 'OTP must be a 6-digit code'),
        }).strict();
        const { email, otp } = schema.parse(req.body);

        const result = await authService.verifySuperAdminOtp(email, otp, {
          ip: req.ip,
          userAgent: req.headers['user-agent'] || '',
        });

        await writeAuditLog({
          action: 'super_admin_otp_login',
          category: 'auth',
          userId: result.user.id,
          userName: result.user.email,
          userRole: 'super_admin',
          ip: req.ip,
          userAgent: req.headers['user-agent'] || '',
          requestId: req.id,
        }).catch(() => {});

        return successResponse(res, {
          accessToken: result.accessToken,
          refreshToken: result.refreshToken,
          user: result.user,
        }, 'OTP verified and logged in');
      } catch (err) {
        if (err instanceof z.ZodError) {
          return res.status(400).json({ success: false, message: 'Validation error', errors: err.issues });
        }
        if (err.isOperational) {
          await writeAuditLog({
            action: 'super_admin_login_failed',
            category: 'auth',
            details: { email: req.body?.email, reason: err.message },
            ip: req.ip,
            requestId: req.id,
          }).catch(() => {});
          return errorResponse(res, err.message, err.statusCode);
        }
        next(err);
      }
    },

    /**
     * POST /api/v1/super-admin/auth/refresh
     */
    async refresh(req, res, next) {
      try {
        const schema = z.object({
          refreshToken: z.string().min(1),
        }).strict();

        const data = schema.parse(req.body);
        const result = await authService.refresh(data.refreshToken, {
          ip: req.ip,
          userAgent: req.headers['user-agent'] || '',
          expectedAudience: 'super_admin',
        });

        return successResponse(res, {
          accessToken: result.accessToken,
          refreshToken: result.refreshToken,
          user: result.user,
        }, 'Token refreshed');
      } catch (err) {
        if (err.isOperational) {
          return errorResponse(res, err.message, err.statusCode);
        }
        next(err);
      }
    },

    /**
     * POST /api/v1/super-admin/auth/logout
     */
    async logout(req, res, next) {
      try {
        const { refreshToken } = req.body || {};
        if (refreshToken) {
          await authService.logout(refreshToken);
        }
        return successResponse(res, null, 'Logged out');
      } catch (err) {
        next(err);
      }
    },
  };
}
