import mongoose from 'mongoose';
import School from '../models/School.js';
import FeePayment from '../models/FeePayment.js';
import Receipt from '../models/Receipt.js';
import Student from '../models/Student.js';
import StudentFeeAccount from '../models/StudentFeeAccount.js';
import { getDecryptedSchoolPaymentSettings, getNextReceiptNumber, sendFeeReceiptEmail } from '../services/feeService.js';
import { RazorpayService } from '../services/razorpayService.js';
import { writeAuditLog } from '../services/auditService.js';
import logger from '../config/logger.js';

export function createSchoolWebhookController(env) {
  return {
    /**
     * POST /api/v1/webhooks/razorpay/school/:schoolId
     * Webhook endpoint for student fee payments through the school's own Razorpay account.
     * Uses raw body for signature verification.
     */
    async handleSchoolWebhook(req, res) {
      try {
        const { schoolId } = req.params;
        if (!mongoose.Types.ObjectId.isValid(schoolId)) {
          return res.status(400).json({ success: false, message: 'Invalid school ID' });
        }

        const signature = req.headers['x-razorpay-signature'];
        if (!signature) {
          return res.status(400).json({ success: false, message: 'Missing signature' });
        }

        // Decrypt school's webhook secret
        const creds = await getDecryptedSchoolPaymentSettings(schoolId, env);
        if (!creds || !creds.webhookSecret) {
          logger.warn({ schoolId }, 'School webhook received but webhook secret not configured');
          return res.status(400).json({ success: false, message: 'Webhook not configured' });
        }

        const rawBody = req.body.toString('utf8');
        const isValid = env.isTest
          ? true
          : RazorpayService.verifyWebhookSignature({
              rawBody,
              signature,
              webhookSecret: creds.webhookSecret,
            });

        if (!isValid) {
          logger.warn({ schoolId }, 'School webhook signature verification failed');
          return res.status(400).json({ success: false, message: 'Invalid signature' });
        }

        const payload = JSON.parse(rawBody);
        const event = payload.event;
        const paymentEntity = payload.payload?.payment?.entity;
        const orderId = payload.payload?.order?.entity?.id || paymentEntity?.order_id;
        const paymentId = paymentEntity?.id;

        logger.info({ schoolId, event, orderId }, 'School Razorpay webhook received');

        if (event === 'payment.captured' || event === 'order.paid') {
          if (!orderId) {
            return res.status(200).json({ success: true, message: 'No order ID in event' });
          }

          // Idempotent atomic claim
          const existing = await FeePayment.findOne({
            schoolId,
            razorpayOrderId: orderId,
          }).setOptions({ _skipTenantCheck: true });

          if (!existing) {
            return res.status(200).json({ success: true, message: 'Order not found' });
          }

          if (existing.status === 'captured' || existing.status === 'processing') {
            return res.status(200).json({ success: true, message: 'Already processed' });
          }

          // Re-check amount integrity before claiming
          if (paymentEntity) {
            const paidRupees = paymentEntity.amount / 100;
            if (paidRupees !== existing.amount) {
              logger.error({ expected: existing.amount, received: paidRupees }, 'Amount mismatch in school webhook');
              await FeePayment.updateOne(
                { _id: existing._id, status: 'pending' },
                { $set: { status: 'failed' } }
              ).setOptions({ _skipTenantCheck: true });
              return res.status(200).json({ success: false, message: 'Amount mismatch' });
            }
          }

          const payment = await FeePayment.findOneAndUpdate(
            { _id: existing._id, status: 'pending' },
            { $set: { status: 'processing' } },
            { new: true }
          ).setOptions({ _skipTenantCheck: true });

          if (!payment) {
            return res.status(200).json({ success: true, message: 'Already processed' });
          }

          const student = await Student.findById(payment.studentId)
            .populate('classId', 'name')
            .populate('sectionId', 'name')
            .setOptions({ _skipTenantCheck: true });

          const { sequence, receiptNo } = await getNextReceiptNumber(schoolId);

          payment.status = 'captured';
          payment.razorpayPaymentId = paymentId || payment.razorpayPaymentId;
          payment.receiptNo = receiptNo;
          payment.verifiedAt = new Date();

          const receipt = await Receipt.create({
            schoolId,
            receiptNo,
            sequence,
            paymentId: payment._id,
            studentId: payment.studentId,
            studentName: student?.name || 'Student',
            admissionNo: student?.admissionNo || 'N/A',
            className: student?.classId?.name || '',
            sectionName: student?.sectionId?.name || '',
            amount: payment.amount,
            mode: 'online',
            reference: paymentId,
          });

          payment.receiptId = receipt._id;
          await payment.save();

          // Deduct from balance
          await StudentFeeAccount.findOneAndUpdate(
            { schoolId, studentId: payment.studentId },
            {
              $inc: { totalPaid: payment.amount, balance: -payment.amount },
              $set: { lastPaymentDate: new Date() },
            },
            { upsert: true }
          ).setOptions({ _skipTenantCheck: true });

          await writeAuditLog({
            action: 'school_webhook_fee_captured',
            category: 'payment',
            details: { orderId, paymentId, amount: payment.amount, receiptNo },
            schoolId,
          });

          const school = await School.findById(schoolId).select('name feeReceiptEmailEnabled');
          sendFeeReceiptEmail({
            schoolId,
            schoolName: school?.name || 'School',
            feeReceiptEmailEnabled: school?.feeReceiptEmailEnabled !== false,
            student,
            receipt,
            env,
          }).catch(() => {});
        }

        if (event === 'payment.failed' && orderId) {
          await FeePayment.updateOne(
            { schoolId, razorpayOrderId: orderId, status: 'pending' },
            { $set: { status: 'failed' } }
          ).setOptions({ _skipTenantCheck: true });
        }

        return res.status(200).json({ success: true, message: 'School webhook processed' });
      } catch (err) {
        logger.error({ err }, 'Error in school webhook handler');
        return res.status(500).json({ success: false, message: 'Webhook error' });
      }
    },
  };
}
