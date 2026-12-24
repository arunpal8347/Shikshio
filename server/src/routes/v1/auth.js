import { Router } from 'express';
import { createAuthController } from '../../controllers/authController.js';
import { authenticate } from '../../middleware/auth.js';
import {
  loginLimiter,
  otpRequestLimiter,
  refreshLimiter,
  passwordChangeLimiter,
  registerLimiter,
} from '../../middleware/rateLimiter.js';

export function createAuthRoutes(env) {
  const router = Router();
  const authController = createAuthController(env);

  // Public routes
  router.get('/school-status', authController.schoolStatus);
  router.post('/login', loginLimiter, authController.login);
  router.post('/admin-otp/request', otpRequestLimiter, authController.requestAdminOtp);
  router.post('/admin-otp/verify', loginLimiter, authController.verifyAdminOtp);
  router.post('/refresh', refreshLimiter, authController.refresh);
  router.post('/forgot-password', registerLimiter, authController.forgotPassword);
  router.post('/reset-password', passwordChangeLimiter, authController.resetPassword);

  // Authenticated routes
  router.post('/logout', authenticate(env), authController.logout);
  router.post('/logout-all', authenticate(env), authController.logoutAll);
  router.post('/change-password', passwordChangeLimiter, authenticate(env), authController.changePassword);

  return router;
}
