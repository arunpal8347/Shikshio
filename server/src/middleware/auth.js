import jwt from 'jsonwebtoken';
import { AppError } from './errorHandler.js';
import User from '../models/User.js';
import SuperAdmin from '../models/SuperAdmin.js';
import logger from '../config/logger.js';

/**
 * Authentication middleware.
 * Verifies JWT access token from Authorization header (Bearer scheme).
 * Attaches req.user and validates tenant matching.
 */
export function authenticate(env) {
  return async (req, res, next) => {
    try {
      const authHeader = req.headers.authorization;
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ success: false, message: 'Authentication required' });
      }

      const token = authHeader.split(' ')[1];
      if (!token) {
        return res.status(401).json({ success: false, message: 'Authentication required' });
      }

      let decoded;
      try {
        decoded = jwt.verify(token, env.JWT_ACCESS_SECRET);
      } catch (err) {
        if (err.name === 'TokenExpiredError') {
          return res.status(401).json({ success: false, message: 'Token expired' });
        }
        return res.status(401).json({ success: false, message: 'Invalid token' });
      }

      // Super admin tokens have audience 'super_admin'
      if (decoded.audience === 'super_admin') {
        if (req.tenantType !== 'admin') {
          return res.status(403).json({
            success: false,
            message: 'Access denied',
          });
        }

        const admin = await SuperAdmin.findById(decoded.userId);
        if (!admin) {
          return res.status(401).json({ success: false, message: 'Token revoked' });
        }
        if (admin.tokenVersion !== decoded.tokenVersion) {
          return res.status(401).json({
            success: false,
            code: 'SESSION_REPLACED',
            message: 'You have been logged out because Super Admin logged in on another device.',
          });
        }

        req.user = {
          id: admin._id,
          email: admin.email,
          role: 'super_admin',
          audience: 'super_admin',
        };
        return next();
      }

      // School user tokens
      if (decoded.audience !== 'school') {
        return res.status(401).json({ success: false, message: 'Invalid token audience' });
      }

      // Verify tenant match: school tokens are ONLY accepted on their exact school subdomain
      if (req.tenantType !== 'school' || !req.schoolId || decoded.schoolId !== req.schoolId.toString()) {
        return res.status(403).json({
          success: false,
          message: 'Access denied: token does not belong to this school',
        });
      }

      // Load the user
      const user = await User.findById(decoded.userId).setOptions({ _skipTenantCheck: true });
      if (!user) {
        return res.status(401).json({ success: false, message: 'User not found' });
      }

      // Check token version (Single active session warning for school_admin)
      if (user.tokenVersion !== decoded.tokenVersion) {
        if (user.role === 'school_admin') {
          return res.status(401).json({
            success: false,
            code: 'SESSION_REPLACED',
            message: 'You have been logged out because School Admin logged in on another device.',
          });
        }
        return res.status(401).json({ success: false, message: 'Token revoked' });
      }

      // Check user status
      if (user.status !== 'active') {
        return res.status(403).json({
          success: false,
          message: 'Account is inactive',
        });
      }

      // Check if this is a restricted token (password-change-only)
      if (decoded.scope === 'password-change-only') {
        const allowedPaths = [
          '/api/v1/auth/change-password',
          '/api/v1/auth/logout',
          '/change-password',
          '/logout',
        ];
        const currentPath = req.originalUrl?.split('?')[0] || req.path;
        if (!allowedPaths.some((p) => currentPath === p || req.path === p)) {
          return res.status(403).json({
            success: false,
            message: 'You must change your password before accessing other features',
            requirePasswordChange: true,
          });
        }
      }

      // For expired schools, only school_admin can proceed
      if (req.schoolExpired && user.role !== 'school_admin') {
        return res.status(402).json({
          success: false,
          message: 'School subscription has expired.',
          schoolStatus: 'expired',
        });
      }

      req.user = {
        id: user._id,
        role: user.role,
        schoolId: user.schoolId,
        name: user.name,
        email: user.email || user.loginId,
        scope: decoded.scope || 'full',
        tokenVersion: user.tokenVersion,
      };

      next();
    } catch (err) {
      logger.error({ err }, 'Authentication error');
      return res.status(500).json({ success: false, message: 'Authentication error' });
    }
  };
}

/**
 * Optional authentication — does not reject unauthenticated requests,
 * but populates req.user if a valid token is present.
 */
export function optionalAuth(env) {
  return async (req, res, next) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return next();
    }

    // Try to authenticate but don't block on failure
    try {
      const token = authHeader.split(' ')[1];
      const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET);
      
      if (decoded.audience === 'school') {
        const user = await User.findById(decoded.userId).setOptions({ _skipTenantCheck: true });
        if (user && user.tokenVersion === decoded.tokenVersion && user.status === 'active') {
          req.user = {
            id: user._id,
            role: user.role,
            schoolId: user.schoolId,
            name: user.name,
          };
        }
      }
    } catch {
      // Silently ignore auth errors for optional auth
    }

    next();
  };
}
