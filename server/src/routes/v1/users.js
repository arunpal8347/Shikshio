import { Router } from 'express';
import { createUserController } from '../../controllers/userController.js';
import { authenticate } from '../../middleware/auth.js';
import { requireRole } from '../../middleware/rbac.js';
import { passwordChangeLimiter } from '../../middleware/rateLimiter.js';

export function createUserRoutes(env) {
  const router = Router();
  const controller = createUserController(env);

  // Admin resets any user's password back to deterministic default
  router.post('/:id/reset-password', passwordChangeLimiter, authenticate(env), requireRole('school_admin'), controller.resetPassword);

  // Admin dashboard widget: accounts that have never logged in
  router.get('/never-logged-in', authenticate(env), requireRole('school_admin'), controller.getNeverLoggedIn);

  return router;
}
