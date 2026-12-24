import { Router } from 'express';
import { createAttendanceController } from '../../controllers/attendanceController.js';
import { authenticate } from '../../middleware/auth.js';
import { requireRole } from '../../middleware/rbac.js';
import { apiWriteLimiter } from '../../middleware/rateLimiter.js';

export function createAttendanceRoutes(env) {
  const router = Router();
  const controller = createAttendanceController(env);

  const adminOnly = [authenticate(env), requireRole('school_admin')];
  const teacherOrAdmin = [authenticate(env), requireRole('school_admin', 'teacher')];
  const allAuthenticated = [authenticate(env)];

  // Student Attendance
  router.post('/mark', apiWriteLimiter, ...teacherOrAdmin, controller.markBulk);
  router.get('/class/:classId/section/:sectionId/date/:date', ...teacherOrAdmin, controller.getClassAttendance);
  router.get('/student/:studentId', ...allAuthenticated, controller.getStudentAttendance);
  router.get('/defaulters', ...teacherOrAdmin, controller.getDefaulters);

  // Staff Attendance (Admin only)
  router.post('/staff', apiWriteLimiter, ...adminOnly, controller.markStaffAttendance);
  router.get('/staff/date/:date', ...adminOnly, controller.getStaffAttendance);

  return router;
}
