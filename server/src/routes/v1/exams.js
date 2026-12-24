import { Router } from 'express';
import { createExamController } from '../../controllers/examController.js';
import { authenticate } from '../../middleware/auth.js';
import { requireRole } from '../../middleware/rbac.js';
import { apiWriteLimiter } from '../../middleware/rateLimiter.js';

export function createExamRoutes(env) {
  const router = Router();
  const controller = createExamController();

  router.use(authenticate(env));

  // List exams
  router.get('/', controller.listExams);

  // Create exam (Admin only)
  router.post('/', apiWriteLimiter, requireRole('school_admin'), controller.createExam);

  // Submit or update marks (Admin or Teacher)
  router.post('/marks', apiWriteLimiter, requireRole('school_admin', 'teacher'), controller.submitMarks);
  router.get('/:examId/marks', requireRole('school_admin', 'teacher'), controller.getExamMarks);

  // View student report cards & all results (Admin, Teacher, Student, Parent)
  router.get('/student/:studentId/results', controller.getStudentResults);
  router.get('/report-card/:studentId/:examId', controller.getStudentReportCard);

  return router;
}
