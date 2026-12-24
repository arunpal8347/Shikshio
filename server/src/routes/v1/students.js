import { Router } from 'express';
import { createStudentController } from '../../controllers/studentController.js';
import { authenticate } from '../../middleware/auth.js';
import { requireRole } from '../../middleware/rbac.js';
import { apiWriteLimiter } from '../../middleware/rateLimiter.js';
import { uploadSingleImage } from '../../middleware/upload.js';

export function createStudentRoutes(env) {
  const router = Router();
  const controller = createStudentController(env);

  const adminOrStaff = [authenticate(env), requireRole('school_admin', 'teacher', 'accountant')];
  const adminAuth = [authenticate(env), requireRole('school_admin')];
  const adminOnly = [apiWriteLimiter, authenticate(env), requireRole('school_admin')];

  router.get('/', ...adminOrStaff, controller.list);
  router.get('/next-admission-no', ...adminAuth, controller.nextAdmissionNo);
  router.post('/promote', ...adminOnly, controller.promote);
  router.get('/:id', authenticate(env), controller.getById);
  router.post('/', ...adminOnly, controller.create);
  router.put('/:id', ...adminOnly, controller.update);
  router.post('/:id/photo', apiWriteLimiter, authenticate(env), uploadSingleImage('photo'), controller.uploadPhoto);
  router.post('/:id/unlock-photo', ...adminOnly, controller.unlockPhoto);
  router.post('/:id/mark-out', ...adminOnly, controller.markOut);
  router.post('/:id/reactivate', ...adminOnly, controller.reactivate);

  return router;
}
