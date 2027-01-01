import { Router } from 'express';
import { createSchoolPaymentSettingsController } from '../../controllers/schoolPaymentSettingsController.js';
import { createSchoolSettingsController } from '../../controllers/schoolSettingsController.js';
import { authenticate } from '../../middleware/auth.js';
import { requireRole } from '../../middleware/rbac.js';
import { apiWriteLimiter } from '../../middleware/rateLimiter.js';
import { uploadSingleImage } from '../../middleware/upload.js';

export function createSettingsRoutes(env) {
  const router = Router();
  const paymentController = createSchoolPaymentSettingsController(env);
  const schoolController = createSchoolSettingsController(env);

  const adminOnly = [authenticate(env), requireRole('school_admin')];

  // School profile & general settings
  router.get('/school', ...adminOnly, schoolController.getSettings);
  router.put('/school', apiWriteLimiter, ...adminOnly, schoolController.updateSettings);
  router.post('/school/logo', apiWriteLimiter, ...adminOnly, uploadSingleImage('logo'), schoolController.uploadLogo);

  // School Razorpay credentials management
  router.get('/razorpay', ...adminOnly, paymentController.getSettings);
  router.post('/razorpay', apiWriteLimiter, ...adminOnly, paymentController.saveSettings);
  router.patch('/razorpay/toggle', apiWriteLimiter, ...adminOnly, paymentController.toggleOnlinePayment);
  router.post('/razorpay/test', apiWriteLimiter, ...adminOnly, paymentController.testConnection);

  return router;
}
