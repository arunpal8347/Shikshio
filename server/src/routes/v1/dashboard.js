import { Router } from 'express';
import { createDashboardController } from '../../controllers/dashboardController.js';
import { authenticate } from '../../middleware/auth.js';

export function createDashboardRoutes(env) {
  const router = Router();
  const controller = createDashboardController();

  router.use(authenticate(env));

  // Role-specific dashboard
  router.get('/', controller.getDashboard);

  return router;
}
