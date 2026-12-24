import { Router } from 'express';
import { createTeacherController } from '../../controllers/teacherController.js';
import { authenticate } from '../../middleware/auth.js';
import { requireRole } from '../../middleware/rbac.js';
import { apiWriteLimiter } from '../../middleware/rateLimiter.js';

export function createTeacherRoutes(env) {
  const router = Router();
  const controller = createTeacherController(env);

  const adminAuth = [authenticate(env), requireRole('school_admin')];
  const adminOnly = [apiWriteLimiter, authenticate(env), requireRole('school_admin')];
  const allStaff = [authenticate(env), requireRole('school_admin', 'teacher', 'accountant')];

  router.get('/', ...allStaff, controller.list);
  router.get('/next-employee-id', ...adminAuth, controller.nextEmployeeId);
  router.get('/:id', ...allStaff, controller.getById);
  router.post('/', ...adminOnly, controller.create);
  router.put('/:id', ...adminOnly, controller.update);
  router.post('/:id/mark-out', ...adminOnly, controller.markOut);
  router.post('/:id/reactivate', ...adminOnly, controller.reactivate);

  return router;
}
