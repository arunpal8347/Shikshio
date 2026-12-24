import { Router } from 'express';
import { createRegisterController } from '../../controllers/registerController.js';
import { requireTenantType } from '../../middleware/rbac.js';
import {
  registerLimiter,
  paymentOrderLimiter,
  paymentVerifyLimiter,
} from '../../middleware/rateLimiter.js';

export function createRegisterRoutes(env) {
  const router = Router();
  const registerController = createRegisterController(env);

  router.use(requireTenantType('register', 'root'));

  router.get('/plans', registerLimiter, registerController.getPlans);
  router.post('/check-slug', registerLimiter, registerController.checkSlug);
  router.post('/order', paymentOrderLimiter, registerController.createOrder);
  router.post('/verify', paymentVerifyLimiter, registerController.verifyPayment);

  return router;
}
