import { Router } from 'express';
import { createSalaryController } from '../../controllers/salaryController.js';
import { authenticate } from '../../middleware/auth.js';
import { requireRole } from '../../middleware/rbac.js';
import { apiWriteLimiter } from '../../middleware/rateLimiter.js';

export function createSalaryRoutes(env) {
  const router = Router();
  const controller = createSalaryController();

  const adminOrAccountant = [authenticate(env), requireRole('school_admin', 'accountant')];

  router.get('/', ...adminOrAccountant, controller.list);
  router.post('/mark', apiWriteLimiter, ...adminOrAccountant, controller.markSalary);
  router.get('/my-slips', authenticate(env), requireRole('teacher'), controller.mySlips);

  return router;
}
