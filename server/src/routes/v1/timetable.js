import { Router } from 'express';
import { createTimetableController } from '../../controllers/timetableController.js';
import { authenticate } from '../../middleware/auth.js';
import { requireRole } from '../../middleware/rbac.js';
import { apiWriteLimiter } from '../../middleware/rateLimiter.js';

export function createTimetableRoutes(env) {
  const router = Router();
  const controller = createTimetableController();

  router.use(authenticate(env));

  // Get current user's schedule (student, teacher, parent)
  router.get('/my-schedule', controller.mySchedule);

  // List timetable entries
  router.get('/', controller.list);

  // Admin creates timetable entries
  router.post('/', apiWriteLimiter, requireRole('school_admin'), controller.create);

  // Admin deletes timetable entry
  router.delete('/:id', apiWriteLimiter, requireRole('school_admin'), controller.delete);

  return router;
}
