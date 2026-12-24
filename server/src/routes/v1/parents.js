import { Router } from 'express';
import { createParentController } from '../../controllers/parentController.js';
import { authenticate } from '../../middleware/auth.js';
import { requireRole } from '../../middleware/rbac.js';

export function createParentRoutes(env) {
  const router = Router();
  const controller = createParentController();

  router.get('/', authenticate(env), requireRole('school_admin', 'accountant'), controller.list);
  router.get('/my-children', authenticate(env), requireRole('parent'), controller.getMyChildren);
  router.get('/:id/children', authenticate(env), requireRole('school_admin', 'teacher', 'accountant'), controller.getParentChildren);

  return router;
}
