import { Router } from 'express';
import { createFeeController } from '../../controllers/feeController.js';
import { authenticate } from '../../middleware/auth.js';
import { requireRole } from '../../middleware/rbac.js';
import {
  paymentOrderLimiter,
  paymentVerifyLimiter,
  apiWriteLimiter,
} from '../../middleware/rateLimiter.js';

export function createFeeRoutes(env) {
  const router = Router();
  const controller = createFeeController(env);

  const adminOrAccountant = [authenticate(env), requireRole('school_admin', 'accountant')];
  const adminOnly = [authenticate(env), requireRole('school_admin')];
  const allAuth = [authenticate(env)];

  // Fee Heads
  router.get('/heads', ...adminOrAccountant, controller.listFeeHeads);
  router.post('/heads', apiWriteLimiter, ...adminOnly, controller.createFeeHead);

  // Fee Structures
  router.get('/structures', ...allAuth, controller.listFeeStructures);
  router.post('/structures', apiWriteLimiter, ...adminOnly, controller.createFeeStructure);

  // Discounts
  router.get('/discounts', ...adminOrAccountant, controller.listDiscounts);
  router.post('/discounts', apiWriteLimiter, ...adminOnly, controller.createDiscount);

  // Student Ledger & dues
  router.get('/my-ledger', ...allAuth, controller.getMyLedger);
  router.get('/student/:studentId/ledger', ...allAuth, controller.getStudentLedger);

  // Payments
  router.post('/pay/offline', apiWriteLimiter, ...adminOrAccountant, controller.payOffline);
  router.post('/pay/online/order', paymentOrderLimiter, ...allAuth, controller.createOnlineOrder);
  router.post('/pay/online/verify', paymentVerifyLimiter, ...allAuth, controller.verifyOnlinePayment);

  // Receipts
  router.get('/receipts', ...adminOrAccountant, controller.listReceipts);
  router.get('/receipts/:id/download', ...allAuth, controller.downloadReceipt);

  // Reports
  router.get('/reports', ...adminOrAccountant, controller.getReports);

  return router;
}
