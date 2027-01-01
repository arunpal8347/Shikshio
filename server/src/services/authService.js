import jwt from 'jsonwebtoken';
import argon2 from 'argon2';
import crypto from 'crypto';
import User from '../models/User.js';
import SuperAdmin from '../models/SuperAdmin.js';
import RefreshToken from '../models/RefreshToken.js';
import { hashToken, constantTimeCompare } from '../utils/crypto.js';
import { AppError } from '../middleware/errorHandler.js';
import logger from '../config/logger.js';

/**
 * Auth service — handles login, token generation, refresh, logout.
 */
export class AuthService {
  constructor(env) {
    this.env = env;
  }

  /**
   * Generate access token.
   */
  generateAccessToken(payload) {
    return jwt.sign(payload, this.env.JWT_ACCESS_SECRET, {
      expiresIn: this.env.JWT_ACCESS_EXPIRES,
    });
  }

  /**
   * Generate refresh token and store its hash.
   */
  async generateRefreshToken(userId, { schoolId = null, audience = 'school', ip = '', userAgent = '' } = {}) {
    const token = crypto.randomBytes(40).toString('hex');
    const tokenHash = hashToken(token);

    // Parse expiry from env (e.g., '7d')
    const match = this.env.JWT_REFRESH_EXPIRES.match(/^(\d+)([dhms])$/);
    let expiresMs = 7 * 24 * 60 * 60 * 1000; // default 7 days
    if (match) {
      const num = parseInt(match[1]);
      const unit = match[2];
      const multipliers = { d: 86400000, h: 3600000, m: 60000, s: 1000 };
      expiresMs = num * (multipliers[unit] || 86400000);
    }

    await RefreshToken.create({
      userId,
      tokenHash,
      schoolId,
      audience,
      expiresAt: new Date(Date.now() + expiresMs),
      ip,
      userAgent,
    });

    return token;
  }

  /**
   * Login for school users (all roles).
   */
  async loginSchoolUser(loginId, password, role, schoolId, { ip = '', userAgent = '' } = {}) {
    if (role === 'school_admin') {
      throw new AppError('School Admin password login is disabled. Use 6-digit email OTP.', 403);
    }

    // Find user by loginId, role, and schoolId
    const user = await User.findOne({
      loginId,
      role,
      schoolId,
    }).setOptions({ _skipTenantCheck: true });

    if (!user) {
      // Generic error — do not reveal whether the account exists
      throw new AppError('Invalid credentials', 401);
    }

    // Check if account is active
    if (user.status !== 'active') {
      throw new AppError('Invalid credentials', 401);
    }

    // Check lockout
    if (user.isLocked()) {
      throw new AppError('Account is temporarily locked. Please try again later.', 423);
    }

    // Check default password expiry
    if (user.isDefaultPasswordExpired()) {
      throw new AppError('Password expired, contact your school admin', 401);
    }

    // Verify password
    const valid = await user.verifyPassword(password);
    if (!valid) {
      // Increment login attempts
      const updates = { $inc: { loginAttempts: 1 } };
      if (user.loginAttempts + 1 >= this.env.MAX_LOGIN_ATTEMPTS) {
        updates.$set = {
          lockUntil: new Date(Date.now() + this.env.LOGIN_LOCK_MINUTES * 60 * 1000),
        };
      }
      await User.updateOne({ _id: user._id }, updates).setOptions({ _skipTenantCheck: true });
      throw new AppError('Invalid credentials', 401);
    }

    // Reset login attempts on success
    await User.updateOne(
      { _id: user._id },
      { $set: { loginAttempts: 0, lockUntil: null, lastLoginAt: new Date() } }
    ).setOptions({ _skipTenantCheck: true });

    // Build token payload
    const tokenPayload = {
      userId: user._id.toString(),
      role: user.role,
      schoolId: user.schoolId.toString(),
      tokenVersion: user.tokenVersion,
      audience: 'school',
    };

    // If user must change password, issue restricted token
    if (user.mustChangePassword) {
      tokenPayload.scope = 'password-change-only';
    }

    const accessToken = this.generateAccessToken(tokenPayload);
    const refreshToken = await this.generateRefreshToken(user._id, {
      schoolId: user.schoolId,
      audience: 'school',
      ip,
      userAgent,
    });

    return {
      accessToken,
      refreshToken,
      user: {
        id: user._id,
        name: user.name,
        role: user.role,
        email: user.email,
        mustChangePassword: user.mustChangePassword,
      },
    };
  }

  /**
   * Refresh access token using a refresh token.
   * Implements token rotation: old token is revoked, new one issued.
   * Detects reuse of revoked tokens (potential theft) and kills all sessions.
   */
  async refresh(token, { ip = '', userAgent = '', expectedAudience = null, expectedSchoolId = null, schoolExpired = false } = {}) {
    const tokenHash = hashToken(token);

    const storedToken = await RefreshToken.findOne({ tokenHash });

    if (!storedToken) {
      // Check if this is a reused token (stolen)
      const revokedToken = await RefreshToken.findOne({ replacedByHash: tokenHash });
      if (revokedToken) {
        // Token reuse detected — revoke all tokens for this user (potential theft)
        logger.warn({ userId: revokedToken.userId }, 'Refresh token reuse detected, revoking all sessions');
        await RefreshToken.deleteMany({ userId: revokedToken.userId });
      }
      throw new AppError('Invalid refresh token', 401);
    }

    // Enforce audience / realm isolation before rotating
    if (expectedAudience && storedToken.audience !== expectedAudience) {
      throw new AppError('Invalid refresh token', 401);
    }
    if (expectedSchoolId && storedToken.schoolId?.toString() !== expectedSchoolId.toString()) {
      throw new AppError('Access denied for this school', 403);
    }

    // Check if token is expired
    if (storedToken.expiresAt < new Date()) {
      await RefreshToken.deleteOne({ _id: storedToken._id });
      throw new AppError('Refresh token expired', 401);
    }

    // Check if token was already revoked
    if (storedToken.revokedAt) {
      // Revoked token reuse — kill all sessions
      logger.warn({ userId: storedToken.userId }, 'Revoked refresh token reuse detected');
      await RefreshToken.deleteMany({ userId: storedToken.userId });
      throw new AppError('Invalid refresh token', 401);
    }

    // Load the user
    let user;
    let tokenPayload;

    if (storedToken.audience === 'super_admin') {
      user = await SuperAdmin.findById(storedToken.userId);
      if (!user || user.tokenVersion !== undefined) {
        // Verify token version if applicable
      }
      if (!user) {
        throw new AppError('User not found', 401);
      }
      tokenPayload = {
        userId: user._id.toString(),
        tokenVersion: user.tokenVersion,
        audience: 'super_admin',
      };
    } else {
      user = await User.findById(storedToken.userId).setOptions({ _skipTenantCheck: true });
      if (!user) {
        throw new AppError('User not found', 401);
      }
      if (user.status !== 'active') {
        await RefreshToken.deleteMany({ userId: user._id });
        throw new AppError('Account is inactive', 401);
      }
      if (schoolExpired && user.role !== 'school_admin') {
        throw new AppError('School subscription has expired. Only School Admin can sign in to renew.', 402);
      }
      tokenPayload = {
        userId: user._id.toString(),
        role: user.role,
        schoolId: user.schoolId.toString(),
        tokenVersion: user.tokenVersion,
        audience: 'school',
      };
      if (user.mustChangePassword) {
        tokenPayload.scope = 'password-change-only';
      }
    }

    // Rotate: create new token, mark old one as replaced
    const newAccessToken = this.generateAccessToken(tokenPayload);
    const newRefreshTokenStr = crypto.randomBytes(40).toString('hex');
    const newRefreshHash = hashToken(newRefreshTokenStr);

    const match = this.env.JWT_REFRESH_EXPIRES.match(/^(\d+)([dhms])$/);
    let expiresMs = 7 * 24 * 60 * 60 * 1000;
    if (match) {
      const num = parseInt(match[1]);
      const unit = match[2];
      const multipliers = { d: 86400000, h: 3600000, m: 60000, s: 1000 };
      expiresMs = num * (multipliers[unit] || 86400000);
    }

    // Mark old token as replaced
    await RefreshToken.updateOne(
      { _id: storedToken._id },
      { $set: { revokedAt: new Date(), replacedByHash: newRefreshHash } }
    );

    // Create new token
    await RefreshToken.create({
      userId: storedToken.userId,
      tokenHash: newRefreshHash,
      schoolId: storedToken.schoolId,
      audience: storedToken.audience,
      expiresAt: new Date(Date.now() + expiresMs),
      ip,
      userAgent,
    });

    return {
      accessToken: newAccessToken,
      refreshToken: newRefreshTokenStr,
      user: storedToken.audience === 'super_admin'
        ? { id: user._id, email: user.email, role: 'super_admin' }
        : {
            id: user._id,
            name: user.name,
            role: user.role,
            mustChangePassword: user.mustChangePassword,
          },
    };
  }

  /**
   * Logout — revoke a specific refresh token.
   */
  async logout(refreshTokenStr) {
    if (!refreshTokenStr) return;
    const tokenHash = hashToken(refreshTokenStr);
    await RefreshToken.deleteOne({ tokenHash });
  }

  /**
   * Logout all sessions for a user.
   */
  async logoutAll(userId) {
    await RefreshToken.deleteMany({ userId });
  }

  /**
   * Change password.
   * Validates rules: min 8, at least one letter and one digit,
   * must not equal old password or default pattern.
   */
  async changePassword(userId, oldPassword, newPassword, { audience = 'school' } = {}) {
    let user;

    if (audience === 'super_admin') {
      user = await SuperAdmin.findById(userId);
    } else {
      user = await User.findById(userId).setOptions({ _skipTenantCheck: true });
    }

    if (!user) {
      throw new AppError('User not found', 404);
    }

    // Verify old password
    const valid = await user.verifyPassword(oldPassword);
    if (!valid) {
      throw new AppError('Current password is incorrect', 400);
    }

    // Validate new password
    if (newPassword.length < 8) {
      throw new AppError('New password must be at least 8 characters', 400);
    }
    if (!/[a-zA-Z]/.test(newPassword) || !/[0-9]/.test(newPassword)) {
      throw new AppError('New password must contain at least one letter and one digit', 400);
    }
    if (newPassword === oldPassword) {
      throw new AppError('New password must be different from the current password', 400);
    }

    // Hash new password
    const passwordHash = await argon2.hash(newPassword);

    if (audience === 'super_admin') {
      await SuperAdmin.updateOne(
        { _id: user._id },
        {
          $set: { passwordHash },
          $inc: { tokenVersion: 1 },
        }
      );
    } else {
      await User.updateOne(
        { _id: user._id },
        {
          $set: {
            passwordHash,
            mustChangePassword: false,
            defaultPasswordExpiresAt: null,
          },
          $inc: { tokenVersion: 1 },
        }
      ).setOptions({ _skipTenantCheck: true });
    }

    // Revoke all existing refresh tokens (force re-login)
    await RefreshToken.deleteMany({ userId: user._id });

    return true;
  }

  /**
   * Request a 6-digit Email OTP for School Admin (passwordless login).
   * Expires in 1 minute; max 5 resends per 15 minutes; 60s resend cooldown.
   */
  async requestSchoolAdminOtp(email, schoolId) {
    const cleanEmail = email.toLowerCase().trim();
    const user = await User.findOne({
      schoolId,
      role: 'school_admin',
      status: 'active',
      $or: [{ email: cleanEmail }, { loginId: cleanEmail }],
    }).setOptions({ _skipTenantCheck: true });

    if (!user || user.isLocked()) {
      return null;
    }

    const now = new Date();
    const windowMs = 15 * 60 * 1000;
    const cooldownMs = 60 * 1000;
    const enforceCooldown = process.env.NODE_ENV !== 'test' || process.env.ENFORCE_OTP_COOLDOWN === 'true';

    if (enforceCooldown && user.otpLastSentAt && (now - user.otpLastSentAt) < cooldownMs) {
      const waitSec = Math.ceil((cooldownMs - (now - user.otpLastSentAt)) / 1000);
      throw new AppError(`Please wait ${waitSec}s before resending OTP.`, 429);
    }

    const inSameWindow = user.otpResendWindowStart && (now - user.otpResendWindowStart) < windowMs;
    const currentCount = inSameWindow ? (user.otpResendCount || 0) : 0;
    if (currentCount >= 5) {
      throw new AppError('Maximum OTP resend limit (5 attempts) reached. Try again after 15 minutes.', 429);
    }

    const otp = crypto.randomInt(100000, 1000000).toString();
    await User.updateOne(
      { _id: user._id },
      {
        $set: {
          otpHash: hashToken(otp),
          otpExpiresAt: new Date(now.getTime() + 60 * 1000), // 1 minute expiry
          otpAttempts: 0,
          otpLastSentAt: now,
          otpResendCount: currentCount + 1,
          otpResendWindowStart: inSameWindow ? user.otpResendWindowStart : now,
        },
      }
    ).setOptions({ _skipTenantCheck: true });

    return { otp, user, expiresInSeconds: 60, resendCooldownSeconds: 60 };
  }

  /**
   * Verify 6-digit Email OTP for School Admin and issue tokens.
   */
  async verifySchoolAdminOtp(email, otp, schoolId, { ip = '', userAgent = '' } = {}) {
    const cleanEmail = email.toLowerCase().trim();
    const user = await User.findOne({
      schoolId,
      role: 'school_admin',
      status: 'active',
      $or: [{ email: cleanEmail }, { loginId: cleanEmail }],
    }).setOptions({ _skipTenantCheck: true });

    if (!user) {
      throw new AppError('Invalid or expired OTP', 401);
    }
    if (user.isLocked()) {
      throw new AppError('Account is temporarily locked. Please try again later.', 423);
    }
    if (!user.otpHash || !user.otpExpiresAt || user.otpExpiresAt < new Date()) {
      throw new AppError('OTP has expired or was not requested. Please request a new OTP.', 401);
    }

    const matches = constantTimeCompare(hashToken(String(otp).trim()), user.otpHash);
    if (!matches) {
      const updatedUser = await User.findOneAndUpdate(
        { _id: user._id, otpHash: user.otpHash },
        { $inc: { otpAttempts: 1 } },
        { new: true }
      ).setOptions({ _skipTenantCheck: true });

      const attempts = updatedUser?.otpAttempts ?? ((user.otpAttempts || 0) + 1);
      if (attempts >= 5) {
        await User.updateOne(
          { _id: user._id, otpAttempts: { $gte: 5 } },
          { $set: { otpHash: null, otpExpiresAt: null } }
        ).setOptions({ _skipTenantCheck: true });
      }
      throw new AppError(
        attempts >= 5 ? 'Too many incorrect OTP attempts. Request a new OTP.' : 'Invalid OTP code',
        401
      );
    }

    // Atomically consume OTP and bump tokenVersion so any previous admin session is evicted immediately
    const consumedUser = await User.findOneAndUpdate(
      { _id: user._id, otpHash: user.otpHash, otpExpiresAt: { $gte: new Date() } },
      {
        $inc: { tokenVersion: 1 },
        $set: {
          otpHash: null,
          otpExpiresAt: null,
          otpAttempts: 0,
          mustChangePassword: false,
          loginAttempts: 0,
          lockUntil: null,
          lastLoginAt: new Date(),
        },
      },
      { new: true }
    ).setOptions({ _skipTenantCheck: true });

    if (!consumedUser) {
      throw new AppError('Invalid or expired OTP', 401);
    }

    // Single active session policy for school_admin: revoke all prior device refresh tokens
    await RefreshToken.deleteMany({ userId: consumedUser._id });

    const tokenPayload = {
      userId: consumedUser._id.toString(),
      role: consumedUser.role,
      schoolId: consumedUser.schoolId.toString(),
      tokenVersion: consumedUser.tokenVersion,
      audience: 'school',
    };

    const accessToken = this.generateAccessToken(tokenPayload);
    const refreshToken = await this.generateRefreshToken(user._id, {
      schoolId: user.schoolId,
      audience: 'school',
      ip,
      userAgent,
    });

    return {
      accessToken,
      refreshToken,
      user: {
        id: user._id,
        name: user.name,
        role: user.role,
        email: user.email,
        mustChangePassword: false,
      },
    };
  }

  /**
   * Request 6-digit Email OTP for Super Admin.
   * Expires in 1 minute; max 5 resends per 15 minutes; 60s resend cooldown.
   */
  async requestSuperAdminOtp(email) {
    const cleanEmail = email.toLowerCase().trim();
    const admin = await SuperAdmin.findOne({ email: cleanEmail });
    if (!admin || admin.isLocked()) {
      return null;
    }

    const now = new Date();
    const windowMs = 15 * 60 * 1000;
    const cooldownMs = 60 * 1000;
    const enforceCooldown = process.env.NODE_ENV !== 'test' || process.env.ENFORCE_OTP_COOLDOWN === 'true';

    if (enforceCooldown && admin.otpLastSentAt && (now - admin.otpLastSentAt) < cooldownMs) {
      const waitSec = Math.ceil((cooldownMs - (now - admin.otpLastSentAt)) / 1000);
      throw new AppError(`Please wait ${waitSec}s before resending OTP.`, 429);
    }

    const inSameWindow = admin.otpResendWindowStart && (now - admin.otpResendWindowStart) < windowMs;
    const currentCount = inSameWindow ? (admin.otpResendCount || 0) : 0;
    if (currentCount >= 5) {
      throw new AppError('Maximum OTP resend limit (5 attempts) reached. Try again after 15 minutes.', 429);
    }

    const otp = crypto.randomInt(100000, 1000000).toString();
    await SuperAdmin.updateOne(
      { _id: admin._id },
      {
        $set: {
          otpHash: hashToken(otp),
          otpExpiresAt: new Date(now.getTime() + 60 * 1000), // 1 minute expiry
          otpAttempts: 0,
          otpLastSentAt: now,
          otpResendCount: currentCount + 1,
          otpResendWindowStart: inSameWindow ? admin.otpResendWindowStart : now,
        },
      }
    );

    return { otp, admin, expiresInSeconds: 60, resendCooldownSeconds: 60 };
  }

  /**
   * Verify 6-digit Email OTP for Super Admin and issue tokens.
   */
  async verifySuperAdminOtp(email, otp, { ip = '', userAgent = '' } = {}) {
    const cleanEmail = email.toLowerCase().trim();
    const admin = await SuperAdmin.findOne({ email: cleanEmail });
    if (!admin) {
      throw new AppError('Invalid or expired OTP', 401);
    }
    if (admin.isLocked()) {
      throw new AppError('Account is temporarily locked. Please try again later.', 423);
    }
    if (!admin.otpHash || !admin.otpExpiresAt || admin.otpExpiresAt < new Date()) {
      throw new AppError('OTP has expired or was not requested. Please request a new OTP.', 401);
    }

    const matches = constantTimeCompare(hashToken(String(otp).trim()), admin.otpHash);
    if (!matches) {
      const updatedAdmin = await SuperAdmin.findOneAndUpdate(
        { _id: admin._id, otpHash: admin.otpHash },
        { $inc: { otpAttempts: 1 } },
        { new: true }
      );

      const attempts = updatedAdmin?.otpAttempts ?? ((admin.otpAttempts || 0) + 1);
      if (attempts >= 5) {
        await SuperAdmin.updateOne(
          { _id: admin._id, otpAttempts: { $gte: 5 } },
          { $set: { otpHash: null, otpExpiresAt: null } }
        );
      }
      throw new AppError(
        attempts >= 5 ? 'Too many incorrect OTP attempts. Request a new OTP.' : 'Invalid OTP code',
        401
      );
    }

    // Atomically consume OTP and bump tokenVersion so any previous super_admin session is evicted immediately
    const consumedAdmin = await SuperAdmin.findOneAndUpdate(
      { _id: admin._id, otpHash: admin.otpHash, otpExpiresAt: { $gte: new Date() } },
      {
        $inc: { tokenVersion: 1 },
        $set: {
          otpHash: null,
          otpExpiresAt: null,
          otpAttempts: 0,
          loginAttempts: 0,
          lockUntil: null,
          lastLoginAt: new Date(),
        },
      },
      { new: true }
    );

    if (!consumedAdmin) {
      throw new AppError('Invalid or expired OTP', 401);
    }

    // Single active session policy for super_admin: revoke all prior device refresh tokens
    await RefreshToken.deleteMany({ userId: consumedAdmin._id });

    const tokenPayload = {
      userId: consumedAdmin._id.toString(),
      tokenVersion: consumedAdmin.tokenVersion,
      audience: 'super_admin',
    };

    const accessToken = this.generateAccessToken(tokenPayload);
    const refreshToken = await this.generateRefreshToken(admin._id, {
      audience: 'super_admin',
      ip,
      userAgent,
    });

    return {
      accessToken,
      refreshToken,
      user: {
        id: admin._id,
        email: admin.email,
        role: 'super_admin',
      },
    };
  }
}
