import { Router } from 'express';
import { createHomeworkController } from '../../controllers/homeworkController.js';
import { authenticate } from '../../middleware/auth.js';
import { requireRole } from '../../middleware/rbac.js';
import { apiWriteLimiter } from '../../middleware/rateLimiter.js';

export function createHomeworkRoutes(env) {
  const router = Router();
  const controller = createHomeworkController();

  router.use(authenticate(env));

  // List homework
  router.get('/', controller.list);

  // Teacher or Admin can post homework
  router.post('/', apiWriteLimiter, requireRole('school_admin', 'teacher'), controller.create);

  // Student submits text or MCQ homework
  router.post('/:id/submit', apiWriteLimiter, requireRole('student'), controller.submit);

  // View submissions
  router.get('/:id/submissions', controller.getSubmissions);

  return router;
}
