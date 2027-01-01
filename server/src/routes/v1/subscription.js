import { Router } from 'express';
import { createSubscriptionController } from '../../controllers/subscriptionController.js';
import { authenticate } from '../../middleware/auth.js';
import { requireRole } from '../../middleware/rbac.js';
import { paymentOrderLimiter, paymentVerifyLimiter } from '../../middleware/rateLimiter.js';

export function createSubscriptionRoutes(env) {
  const router = Router();
  const subController = createSubscriptionController(env);

  // School admin only
  const schoolAdminOnly = [authenticate(env), requireRole('school_admin')];

  router.get('/current', ...schoolAdminOnly, subController.getCurrent);
  router.get('/payments', ...schoolAdminOnly, subController.listPayments);
  router.post('/renew/order', paymentOrderLimiter, ...schoolAdminOnly, subController.createRenewalOrder);
  router.post('/renew/verify', paymentVerifyLimiter, ...schoolAdminOnly, subController.verifyRenewal);
  router.get('/invoice/:paymentId', ...schoolAdminOnly, subController.downloadInvoice);

  return router;
}
