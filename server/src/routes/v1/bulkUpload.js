import { Router } from 'express';
import { createBulkUploadController } from '../../controllers/bulkUploadController.js';
import { authenticate } from '../../middleware/auth.js';
import { requireRole } from '../../middleware/rbac.js';
import { bulkUploadLimiter } from '../../middleware/rateLimiter.js';

export function createBulkUploadRoutes(env) {
  const router = Router();
  const controller = createBulkUploadController(env);

  const adminOnly = [authenticate(env), requireRole('school_admin')];

  router.get('/template/:type', ...adminOnly, controller.downloadTemplate);
  router.post('/students', bulkUploadLimiter, ...adminOnly, controller.uploadMiddleware, controller.uploadStudents);
  router.post('/credentials', ...adminOnly, controller.downloadCredentials);

  return router;
}
