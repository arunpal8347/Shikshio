import { z } from 'zod';
import School from '../models/School.js';
import Plan from '../models/Plan.js';
import PlatformSettings from '../models/PlatformSettings.js';
import SubscriptionPayment from '../models/SubscriptionPayment.js';
import { RazorpayService } from '../services/razorpayService.js';
import { generatePaymentSubscriptionReceiptPDF, resolveBillingIssuer } from '../services/pdfService.js';
import { sendEmail } from '../services/emailService.js';
import { writeAuditLog } from '../services/auditService.js';
import { escapeHtml } from '../utils/sanitize.js';
import { successResponse } from '../utils/apiResponse.js';
import { AppError } from '../middleware/errorHandler.js';

export function createSubscriptionController(env) {
  return {
    /**
     * GET /api/v1/subscription/current
     * Get current subscription info for the school.
     */
    async getCurrent(req, res, next) {
      try {
        const school = await School.findById(req.schoolId).populate('planId');
        if (!school) throw new AppError('School not found', 404);

        const currentPlan = school.planId;
        const renewalPrice = school.customPrice != null ? school.customPrice : (currentPlan ? currentPlan.getEffectivePrice() : 9999);

        return successResponse(res, {
          status: school.status,
          plan: currentPlan,
          startsAt: school.subscriptionStartsAt,
          endsAt: school.subscriptionEndsAt,
          renewalPrice,
          isExpired: school.status === 'expired' || (school.subscriptionEndsAt && new Date() > school.subscriptionEndsAt),
        });
      } catch (err) {
        next(err);
      }
    },

    /**
     * POST /api/v1/subscription/renew/order
     * Step 1 of renewal: Create order with server-calculated price.
     */
    async createRenewalOrder(req, res, next) {
      try {
        const school = await School.findById(req.schoolId).populate('planId');
        if (!school) throw new AppError('School not found', 404);

        // Fetch active plan or fallback to school's existing plan
        let plan = school.planId;
        if (!plan) {
          plan = await Plan.findOne({ isActive: true }).sort('basePrice');
          if (!plan) throw new AppError('No active plan found for renewal', 400);
        }

        // Effective renewal price: custom price if set by owner, else current active offer/base price
        const effectivePrice = school.customPrice != null
          ? school.customPrice
          : plan.getEffectivePrice();

        const order = await RazorpayService.createOwnerOrder(env, {
          amount: effectivePrice,
          currency: plan.currency || 'INR',
          notes: {
            type: 'renewal',
            schoolId: school._id.toString(),
            slug: school.slug,
          },
        });

        await SubscriptionPayment.create({
          schoolId: school._id,
          planId: plan._id,
          type: 'renewal',
          amount: effectivePrice,
          currency: plan.currency || 'INR',
          razorpayOrderId: order.id,
          status: 'pending',
          createdBy: req.user.id,
        });

        return successResponse(res, {
          orderId: order.id,
          amount: effectivePrice,
          currency: plan.currency || 'INR',
          keyId: env.OWNER_RAZORPAY_KEY_ID,
        }, 'Renewal order created');
      } catch (err) {
        next(err);
      }
    },

    /**
     * POST /api/v1/subscription/renew/verify
     * Step 2 of renewal: Verify signature and extend subscription.
     */
    async verifyRenewal(req, res, next) {
      try {
        const schema = z.object({
          razorpayOrderId: z.string().min(1),
          razorpayPaymentId: z.string().min(1),
          razorpaySignature: z.string().min(1),
        }).strict();

        const { razorpayOrderId, razorpayPaymentId, razorpaySignature } = schema.parse(req.body);

        const existingPending = await SubscriptionPayment.findOne({
          razorpayOrderId,
          status: 'pending',
          schoolId: req.schoolId,
        });

        if (!existingPending) {
          throw new AppError('Pending renewal payment not found', 400);
        }

        const isValid = env.isTest
          ? true
          : RazorpayService.verifyPaymentSignature({
              orderId: razorpayOrderId,
              paymentId: razorpayPaymentId,
              signature: razorpaySignature,
              secret: env.OWNER_RAZORPAY_KEY_SECRET,
            });

        if (!isValid) {
          await SubscriptionPayment.updateOne(
            { _id: existingPending._id, status: 'pending' },
            { $set: { status: 'failed' } }
          );
          throw new AppError('Invalid payment signature', 400);
        }

        // Atomic claim prevents 100x concurrent renewal extensions on one payment
        const payment = await SubscriptionPayment.findOneAndUpdate(
          { razorpayOrderId, status: 'pending', schoolId: req.schoolId },
          { $set: { status: 'processing' } },
          { new: true }
        );
        if (!payment) {
          throw new AppError('Pending renewal payment not found', 400);
        }

        const school = await School.findById(req.schoolId);
        const plan = await Plan.findById(payment.planId) || { durationDays: 365 };

        // Renewal extends from current endsAt if still active, or from today if already expired
        const now = new Date();
        const baseDate = school.subscriptionEndsAt && school.subscriptionEndsAt > now
          ? school.subscriptionEndsAt
          : now;

        const newEndsAt = new Date(baseDate.getTime() + plan.durationDays * 24 * 60 * 60 * 1000);

        school.subscriptionEndsAt = newEndsAt;
        school.status = 'active';
        await school.save();

        payment.razorpayPaymentId = razorpayPaymentId;
        payment.razorpaySignature = razorpaySignature;
        payment.status = 'captured';
        payment.verifiedAt = now;
        await payment.save();

        await writeAuditLog({
          action: 'subscription_renewed',
          category: 'payment',
          userId: req.user.id,
          userName: req.user.name,
          userRole: req.user.role,
          targetType: 'School',
          targetId: school._id,
          targetName: school.name,
          details: { amount: payment.amount, newEndsAt },
          ip: req.ip,
          requestId: req.id,
          schoolId: school._id,
        });

        const platform = await PlatformSettings.getGlobal();
        if (school.adminEmail && platform.subscriptionEmailEnabled) {
          sendEmail({
            to: school.adminEmail,
            subject: `Subscription Renewed — ${escapeHtml(school.name)} (${escapeHtml(env.APP_NAME)})`,
            html: `
              <h2>Subscription Renewed Successfully</h2>
              <p>Hello ${escapeHtml(school.adminName || 'Admin')},</p>
              <p>Your subscription for <strong>${escapeHtml(school.name)}</strong> has been renewed.</p>
              <ul>
                <li>Amount Paid: INR ${payment.amount}</li>
                <li>Valid Until: ${newEndsAt.toLocaleDateString('en-IN')}</li>
              </ul>
              <hr />
              <p style="font-size:12px;color:#666;">${escapeHtml(env.APP_NAME)} — A product of ${escapeHtml(env.APP_PARENT_COMPANY)}</p>
            `,
            env,
          }).catch(() => {});
        }

        return successResponse(res, {
          status: school.status,
          subscriptionEndsAt: school.subscriptionEndsAt,
        }, 'Subscription renewed successfully');
      } catch (err) {
        if (err instanceof z.ZodError) {
          return res.status(400).json({ success: false, message: 'Validation error' });
        }
        next(err);
      }
    },

    /**
     * GET /api/v1/subscription/payments
     * List all subscription payments & receipts for the logged-in school.
     */
    async listPayments(req, res, next) {
      try {
        const [payments, platform] = await Promise.all([
          SubscriptionPayment.find({
            schoolId: req.schoolId,
            status: { $in: ['captured', 'manual'] },
          })
            .sort('-createdAt')
            .populate('planId', 'name durationDays currency'),
          PlatformSettings.getGlobal(),
        ]);

        const totalPaid = payments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
        const issuer = resolveBillingIssuer(platform, env);

        return successResponse(res, {
          payments: payments.map((p) => ({
            _id: p._id,
            invoiceNumber: `INV-${p._id.toString().slice(-8).toUpperCase()}`,
            type: p.type,
            planName: p.planId?.name || 'Annual Plan',
            durationDays: p.planId?.durationDays || 365,
            amount: p.amount,
            currency: p.currency || 'INR',
            status: p.status,
            paymentRef: p.razorpayPaymentId || p.manualReference || p._id.toString(),
            razorpayOrderId: p.razorpayOrderId || '',
            date: p.verifiedAt || p.createdAt,
          })),
          totalPaid,
          issuer,
        });
      } catch (err) {
        next(err);
      }
    },

    /**
     * GET /api/v1/subscription/invoice/:paymentId
     * Download subscription PDF invoice.
     */
    async downloadInvoice(req, res, next) {
      try {
        const [payment, school, platform] = await Promise.all([
          SubscriptionPayment.findOne({
            _id: req.params.paymentId,
            schoolId: req.schoolId,
            status: { $in: ['captured', 'manual'] },
          }).populate('planId'),
          School.findById(req.schoolId),
          PlatformSettings.getGlobal(),
        ]);

        if (!payment || !school) throw new AppError('Invoice not found', 404);

        const pdfBuffer = await generatePaymentSubscriptionReceiptPDF({
          payment,
          school,
          platform,
          env,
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
