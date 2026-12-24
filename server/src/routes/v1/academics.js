import { Router } from 'express';
import { createAcademicController } from '../../controllers/academicController.js';
import { authenticate } from '../../middleware/auth.js';
import { requireRole } from '../../middleware/rbac.js';
import { apiWriteLimiter } from '../../middleware/rateLimiter.js';

export function createAcademicRoutes(env) {
  const router = Router();
  const controller = createAcademicController();

  const auth = [authenticate(env)];
  const adminOnly = [apiWriteLimiter, authenticate(env), requireRole('school_admin')];

  // Academic Years
  router.get('/years', ...auth, controller.listAcademicYears);
  router.post('/years', ...adminOnly, controller.createAcademicYear);
  router.put('/years/:id/current', ...adminOnly, controller.setCurrentAcademicYear);

  // Classes
  router.get('/classes', ...auth, controller.listClasses);
  router.post('/classes', ...adminOnly, controller.createClass);
  router.put('/classes/:id/teacher', ...adminOnly, controller.assignClassTeacher);

  // Sections
  router.get('/sections', ...auth, controller.listSections);
  router.post('/sections', ...adminOnly, controller.createSection);
  router.put('/sections/:id/teacher', ...adminOnly, controller.assignSectionTeacher);

  // Subjects
  router.get('/subjects', ...auth, controller.listSubjects);
  router.post('/subjects', ...adminOnly, controller.createSubject);

  return router;
}
