import { Router } from 'express';
import { createWebhookController } from '../../controllers/webhookController.js';
import { createSchoolWebhookController } from '../../controllers/schoolWebhookController.js';
import { webhookLimiter } from '../../middleware/rateLimiter.js';

export function createWebhookRoutes(env) {
  const router = Router();
  const ownerWebhookController = createWebhookController(env);
  const schoolWebhookController = createSchoolWebhookController(env);

  // Owner Razorpay webhooks
  router.post('/razorpay/owner', webhookLimiter, ownerWebhookController.handleOwnerWebhook);

  // School Razorpay webhooks
  router.post('/razorpay/school/:schoolId', webhookLimiter, schoolWebhookController.handleSchoolWebhook);

  return router;
}
