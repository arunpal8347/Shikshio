import { Router } from 'express';
import { createSuperAdminAuthController } from '../../controllers/superAdminAuthController.js';
import { createSchoolController } from '../../controllers/superAdminSchoolController.js';
import { createPlanController } from '../../controllers/superAdminPlanController.js';
import { createDashboardController } from '../../controllers/superAdminDashboardController.js';
import { createAuditLogController } from '../../controllers/auditLogController.js';
import { createPaymentController } from '../../controllers/superAdminPaymentController.js';
import { createSuperAdminSettingsController } from '../../controllers/superAdminSettingsController.js';
import { authenticate } from '../../middleware/auth.js';
import { requireRole, requireTenantType } from '../../middleware/rbac.js';
import {
  loginLimiter,
  otpRequestLimiter,
  refreshLimiter,
  apiWriteLimiter,
} from '../../middleware/rateLimiter.js';

export function createSuperAdminRoutes(env) {
  const router = Router();
  const authController = createSuperAdminAuthController(env);
  const schoolController = createSchoolController(env);
  const planController = createPlanController(env);
  const dashboardController = createDashboardController(env);
  const auditLogController = createAuditLogController();
  const paymentController = createPaymentController(env);
  const settingsController = createSuperAdminSettingsController(env);

  // Enforce super-admin subdomain
  router.use(requireTenantType('admin'));

  // Auth (public — passwordless 6-digit Gmail OTP only)
  router.post('/auth/otp/request', otpRequestLimiter, authController.requestOtp);
  router.post('/auth/otp/verify', loginLimiter, authController.verifyOtp);
  router.post('/auth/refresh', refreshLimiter, authController.refresh);
  router.post('/auth/logout', apiWriteLimiter, authController.logout);

  // All routes below require super_admin auth
  const auth = [authenticate(env), requireRole('super_admin')];

  // Dashboard
  router.get('/dashboard', ...auth, dashboardController.getDashboard);

  // Plans
  router.get('/plans', ...auth, planController.list);
  router.get('/plans/:id', ...auth, planController.getById);
  router.post('/plans', apiWriteLimiter, ...auth, planController.create);
  router.put('/plans/:id', apiWriteLimiter, ...auth, planController.update);

  // Schools
  router.get('/schools', ...auth, schoolController.list);
  router.post('/schools', apiWriteLimiter, ...auth, schoolController.createManualSchool);
  router.get('/schools/export/csv', ...auth, schoolController.exportSchoolsCsv);
  router.get('/schools/:id', ...auth, schoolController.getById);
  router.put('/schools/:id/profile', apiWriteLimiter, ...auth, schoolController.updateProfile);
  router.put('/schools/:id/admin-email', apiWriteLimiter, ...auth, schoolController.updateAdminEmail);
  router.put('/schools/:id/razorpay', apiWriteLimiter, ...auth, schoolController.updateRazorpay);
  router.patch('/schools/:id/razorpay/toggle', apiWriteLimiter, ...auth, schoolController.toggleRazorpay);
  router.post('/schools/:id/razorpay/test', apiWriteLimiter, ...auth, schoolController.testRazorpay);
  router.post('/schools/:id/unlock-users', apiWriteLimiter, ...auth, schoolController.unlockUsers);
  router.post('/schools/:id/pause', apiWriteLimiter, ...auth, schoolController.pause);
  router.post('/schools/:id/resume', apiWriteLimiter, ...auth, schoolController.resume);
  router.post('/schools/:id/suspend', apiWriteLimiter, ...auth, schoolController.suspend);
  router.post('/schools/:id/extend', apiWriteLimiter, ...auth, schoolController.extend);
  router.post('/schools/:id/custom-price', apiWriteLimiter, ...auth, schoolController.customPrice);
  router.post('/schools/:id/manual-payment', apiWriteLimiter, ...auth, schoolController.manualPayment);
  router.post('/schools/:id/reset-admin-password', apiWriteLimiter, ...auth, schoolController.resetAdminPassword);
  router.put('/schools/:id/notifications', apiWriteLimiter, ...auth, schoolController.updateNotifications);
  router.post('/schools/:id/unlock-logo', apiWriteLimiter, ...auth, schoolController.unlockLogo);

  // Global Platform Email & Notification Settings
  router.get('/settings', ...auth, settingsController.getSettings);
  router.put('/settings', apiWriteLimiter, ...auth, settingsController.updateSettings);

  // Payments & Invoices
  router.get('/payments', ...auth, paymentController.list);
  router.get('/payments/:id/invoice', ...auth, paymentController.downloadInvoice);

  // Audit logs
  router.get('/audit-logs', ...auth, auditLogController.list);

  return router;
}
