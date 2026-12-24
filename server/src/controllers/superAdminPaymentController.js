import { z } from 'zod';
import SubscriptionPayment from '../models/SubscriptionPayment.js';
import { generateSubscriptionInvoicePDF } from '../services/pdfService.js';
import { paginatedResponse } from '../utils/apiResponse.js';
import { AppError } from '../middleware/errorHandler.js';

export function createPaymentController(env) {
  return {
    /**
     * GET /api/v1/super-admin/payments
     */
    async list(req, res, next) {
      try {
        const schema = z.object({
          page: z.coerce.number().int().positive().default(1),
          limit: z.coerce.number().int().min(1).max(100).default(20),
          status: z.enum(['pending', 'captured', 'failed', 'manual']).optional(),
          type: z.enum(['new', 'renewal', 'manual', 'extension']).optional(),
          schoolId: z.string().regex(/^[0-9a-fA-F]{24}$/).optional(),
        });

        const query = schema.parse(req.query);
        const filter = {};

        if (query.status) filter.status = query.status;
        if (query.type) filter.type = query.type;
        if (query.schoolId) filter.schoolId = query.schoolId;

        const skip = (query.page - 1) * query.limit;
        const [payments, total] = await Promise.all([
          SubscriptionPayment.find(filter)
            .sort('-createdAt')
            .skip(skip)
            .limit(query.limit)
            .populate('schoolId', 'name slug')
            .populate('planId', 'name'),
          SubscriptionPayment.countDocuments(filter),
        ]);

        return paginatedResponse(res, payments, {
          page: query.page,
          limit: query.limit,
          total,
        });
      } catch (err) {
        if (err instanceof z.ZodError) {
          return res.status(400).json({ success: false, message: 'Validation error' });
        }
        next(err);
      }
    },

    /**
     * GET /api/v1/super-admin/payments/:id/invoice
     */
    async downloadInvoice(req, res, next) {
      try {
        const payment = await SubscriptionPayment.findOne({
          _id: req.params.id,
          status: { $in: ['captured', 'manual'] },
        })
          .populate('schoolId')
          .populate('planId');

        if (!payment || !payment.schoolId) {
          throw new AppError('Invoice not found', 404);
        }

        const school = payment.schoolId;
        const pdfBuffer = await generateSubscriptionInvoicePDF({
          invoiceNumber: `INV-${payment._id.toString().slice(-8).toUpperCase()}`,
          date: payment.verifiedAt || payment.createdAt,
          schoolName: school.name,
          schoolSlug: school.slug,
          adminName: school.adminName,
          adminEmail: school.adminEmail,
          address: school.address,
          planName: payment.planId?.name || 'Annual Plan',
          durationDays: payment.planId?.durationDays || 365,
          amount: payment.amount,
          currency: payment.currency || 'INR',
          paymentId: payment.razorpayPaymentId || payment.manualReference || payment._id.toString(),
          appName: env.APP_NAME,
          parentCompany: env.APP_PARENT_COMPANY,
          parentUrl: env.APP_PARENT_URL,
          supportEmail: env.APP_SUPPORT_EMAIL,
        });

        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename="invoice-${payment._id}.pdf"`);
        return res.send(pdfBuffer);
      } catch (err) {
        next(err);
      }
    },
  };
}
