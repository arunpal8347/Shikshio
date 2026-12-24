import { Router } from 'express';
import { createNoticeController } from '../../controllers/noticeController.js';
import { authenticate } from '../../middleware/auth.js';
import { requireRole } from '../../middleware/rbac.js';
import { apiWriteLimiter } from '../../middleware/rateLimiter.js';

export function createNoticeRoutes(env) {
  const router = Router();
  const controller = createNoticeController();

  router.use(authenticate(env));

  // All authenticated school users can list notices (filtered by role)
  router.get('/', controller.list);

  // Admin and teacher can create notices
  router.post('/', apiWriteLimiter, requireRole('school_admin', 'teacher'), controller.create);

  // Admin can delete notices
  router.delete('/:id', apiWriteLimiter, requireRole('school_admin'), controller.delete);

  return router;
}
