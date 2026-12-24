import { Router } from 'express';
import { requireTenantType } from '../../middleware/rbac.js';
import { createAuthRoutes } from './auth.js';
import { createSuperAdminRoutes } from './superAdmin.js';
import { createRegisterRoutes } from './register.js';
import { createSubscriptionRoutes } from './subscription.js';
import { createWebhookRoutes } from './webhooks.js';
import { createAcademicRoutes } from './academics.js';
import { createStudentRoutes } from './students.js';
import { createTeacherRoutes } from './teachers.js';
import { createParentRoutes } from './parents.js';
import { createUserRoutes } from './users.js';
import { createBulkUploadRoutes } from './bulkUpload.js';
import { createAttendanceRoutes } from './attendance.js';
import { createFeeRoutes } from './fees.js';
import { createSettingsRoutes } from './settings.js';
import { createNoticeRoutes } from './notices.js';
import { createHomeworkRoutes } from './homework.js';
import { createExamRoutes } from './exams.js';
import { createTimetableRoutes } from './timetable.js';
import { createDashboardRoutes } from './dashboard.js';
import { createMediaRoutes } from './media.js';
import { createSalaryRoutes } from './salary.js';
import { createLibraryRoutes } from './library.js';

export function createRouter(env) {
  const router = Router();
  const schoolOnly = requireTenantType('school');

  // Health check
  router.get('/health', (req, res) => {
    res.json({ success: true, message: 'OK', timestamp: new Date().toISOString() });
  });

  // Auth routes (school subdomain + status check)
  router.use('/auth', createAuthRoutes(env));

  // Super admin routes (admin subdomain, obfuscated prefix in non-test environments)
  router.use(`/${env.SUPER_ADMIN_API_PREFIX || 'super-admin'}`, createSuperAdminRoutes(env));

  // Public onboarding / registration (app subdomain)
  router.use('/register', createRegisterRoutes(env));

  // Webhooks (verified via HMAC signature)
  router.use('/webhooks', createWebhookRoutes(env));

  // School subscription management & renewal (school subdomain)
  router.use('/subscription', schoolOnly, createSubscriptionRoutes(env));

  // School Core Modules (school subdomain only)
  router.use('/academics', schoolOnly, createAcademicRoutes(env));
  router.use('/students', schoolOnly, createStudentRoutes(env));
  router.use('/teachers', schoolOnly, createTeacherRoutes(env));
  router.use('/parents', schoolOnly, createParentRoutes(env));
  router.use('/users', schoolOnly, createUserRoutes(env));
  router.use('/bulk-upload', schoolOnly, createBulkUploadRoutes(env));
  router.use('/attendance', schoolOnly, createAttendanceRoutes(env));
  router.use('/fees', schoolOnly, createFeeRoutes(env));
  router.use('/settings', schoolOnly, createSettingsRoutes(env));

  // Notice board, Homework, Exams & Marks, Timetable, Dashboard
  router.use('/notices', schoolOnly, createNoticeRoutes(env));
  router.use('/homework', schoolOnly, createHomeworkRoutes(env));
  router.use('/exams', schoolOnly, createExamRoutes(env));
  router.use('/timetable', schoolOnly, createTimetableRoutes(env));
  router.use('/dashboard', schoolOnly, createDashboardRoutes(env));
  router.use('/media', schoolOnly, createMediaRoutes());
  router.use('/salary', schoolOnly, createSalaryRoutes(env));
  router.use('/library', schoolOnly, createLibraryRoutes(env));

  return router;
}
