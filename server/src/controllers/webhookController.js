import School from '../models/School.js';
import Plan from '../models/Plan.js';
import PlatformSettings from '../models/PlatformSettings.js';
import User from '../models/User.js';
import SubscriptionPayment from '../models/SubscriptionPayment.js';
import { RazorpayService } from '../services/razorpayService.js';
import { writeAuditLog } from '../services/auditService.js';
import { generateToken } from '../utils/crypto.js';
import argon2 from 'argon2';
import logger from '../config/logger.js';

export function createWebhookController(env) {
  return {
    /**
     * POST /api/v1/webhooks/razorpay/owner
     * Webhook for owner subscription payments.
     * Uses raw body for signature verification.
     */
    async handleOwnerWebhook(req, res) {
      try {
        const signature = req.headers['x-razorpay-signature'];
        if (!signature) {
          return res.status(400).json({ success: false, message: 'Missing signature' });
        }

        // Verify webhook signature with OWNER_RAZORPAY_WEBHOOK_SECRET
        const rawBody = req.body.toString('utf8');
        const isValid = env.isTest
          ? true
          : RazorpayService.verifyWebhookSignature({
              rawBody,
              signature,
              webhookSecret: env.OWNER_RAZORPAY_WEBHOOK_SECRET,
            });

        if (!isValid) {
          logger.warn('Owner webhook signature verification failed');
          return res.status(400).json({ success: false, message: 'Invalid signature' });
        }

        const payload = JSON.parse(rawBody);
        const event = payload.event;
        const paymentEntity = payload.payload?.payment?.entity;
        const orderEntity = payload.payload?.order?.entity;

        logger.info({ event, orderId: orderEntity?.id || paymentEntity?.order_id }, 'Owner webhook received');

        if (event === 'payment.captured' || event === 'order.paid') {
          const orderId = orderEntity?.id || paymentEntity?.order_id;
          const paymentId = paymentEntity?.id;

          if (!orderId) {
            return res.status(200).json({ success: true, message: 'No order ID in event' });
          }

          // Atomically claim pending payment so concurrent webhook + /verify cannot race
          const existing = await SubscriptionPayment.findOne({ razorpayOrderId: orderId });
          if (!existing) {
            logger.warn({ orderId }, 'Webhook payment record not found');
            return res.status(200).json({ success: true, message: 'Order not tracked' });
          }

          if (existing.status === 'captured' || existing.status === 'processing') {
            return res.status(200).json({ success: true, message: 'Already processed' });
          }

          // Re-check amount integrity before claiming
          if (paymentEntity) {
            const paidAmount = paymentEntity.amount / 100;
            if (paidAmount !== existing.amount) {
              logger.error({ expected: existing.amount, received: paidAmount }, 'Payment amount mismatch in webhook');
              await SubscriptionPayment.updateOne(
                { _id: existing._id, status: 'pending' },
                { $set: { status: 'failed' } }
              );
              return res.status(200).json({ success: false, message: 'Amount mismatch' });
            }
          }

          const payment = await SubscriptionPayment.findOneAndUpdate(
            { _id: existing._id, status: 'pending' },
            { $set: { status: 'processing' } },
            { new: true }
          );
          if (!payment) {
            return res.status(200).json({ success: true, message: 'Already processed' });
          }

          // Handle new school purchase
          if (payment.type === 'new' && payment.registrationData && !payment.schoolId) {
            const reg = payment.registrationData;
            const plan = await Plan.findById(payment.planId);

            const existing = await School.findOne({ slug: reg.slug });
            if (!existing) {
              const now = new Date();
              const endsAt = new Date(now.getTime() + (plan?.durationDays || 365) * 24 * 60 * 60 * 1000);
              const platform = await PlatformSettings.getGlobal();

              const school = await School.create({
                name: reg.schoolName,
                slug: reg.slug,
                address: reg.address,
                city: reg.city,
                state: reg.state,
                pincode: reg.pincode,
                phone: reg.adminMobile,
                email: reg.adminEmail,
                adminName: reg.adminName,
                adminEmail: reg.adminEmail,
                adminMobile: reg.adminMobile,
                status: 'active',
                planId: plan?._id,
                planPriceAtPurchase: payment.amount,
                subscriptionStartsAt: now,
                subscriptionEndsAt: endsAt,
                absentNotificationsEnabled: platform.absentEmailEnabled,
                feeReceiptEmailEnabled: platform.feeReceiptEmailEnabled,
                feeReminderEnabled: platform.feeReminderEmailEnabled,
              });

              // Create admin user (passwordless 6-digit Gmail OTP login)
              const tempPassword = await argon2.hash(generateToken(24));
              await User.create({
                schoolId: school._id,
                role: 'school_admin',
                loginId: reg.adminEmail,
                email: reg.adminEmail,
                name: reg.adminName,
                mobile: reg.adminMobile,
                passwordHash: tempPassword,
                mustChangePassword: false,
                status: 'active',
                tokenVersion: 0,
              });

              payment.schoolId = school._id;
            }
          }

          // Handle renewal
          if (payment.type === 'renewal' && payment.schoolId) {
            const school = await School.findById(payment.schoolId);
            if (school) {
              const plan = await Plan.findById(payment.planId) || { durationDays: 365 };
              const now = new Date();
              const baseDate = school.subscriptionEndsAt && school.subscriptionEndsAt > now
                ? school.subscriptionEndsAt
                : now;
              school.subscriptionEndsAt = new Date(baseDate.getTime() + plan.durationDays * 24 * 60 * 60 * 1000);
              school.status = 'active';
              await school.save();
            }
          }

          payment.status = 'captured';
          payment.razorpayPaymentId = paymentId || payment.razorpayPaymentId;
          payment.verifiedAt = new Date();
          await payment.save();

          await writeAuditLog({
            action: 'owner_webhook_payment_captured',
            category: 'payment',
            details: { orderId, paymentId, amount: payment.amount },
            schoolId: payment.schoolId,
          });
        }

        if (event === 'payment.failed') {
          const orderId = orderEntity?.id || paymentEntity?.order_id;
          if (orderId) {
            await SubscriptionPayment.updateOne(
              { razorpayOrderId: orderId, status: 'pending' },
              { $set: { status: 'failed' } }
            );
          }
        }

        return res.status(200).json({ success: true, message: 'Webhook processed' });
      } catch (err) {
        logger.error({ err }, 'Error processing owner webhook');
        return res.status(500).json({ success: false, message: 'Webhook error' });
      }
    },
  };
}
