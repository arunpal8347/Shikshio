import { Router } from 'express';
import { createLibraryController } from '../../controllers/libraryController.js';
import { authenticate } from '../../middleware/auth.js';
import { requireRole } from '../../middleware/rbac.js';
import { apiWriteLimiter } from '../../middleware/rateLimiter.js';

export function createLibraryRoutes(env) {
  const router = Router();
  const controller = createLibraryController();

  router.use(authenticate(env));

  const staffOnly = requireRole('school_admin', 'teacher');

  router.get('/books', controller.listBooks);
  router.post('/books', apiWriteLimiter, staffOnly, controller.addBook);
  router.get('/issues', controller.listIssues);
  router.post('/issue', apiWriteLimiter, staffOnly, controller.issueBook);
  router.post('/return/:issueId', apiWriteLimiter, staffOnly, controller.returnBook);

  return router;
}
