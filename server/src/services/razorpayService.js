import crypto from 'crypto';
import Razorpay from 'razorpay';
import { constantTimeCompare } from '../utils/crypto.js';
import { AppError } from '../middleware/errorHandler.js';
import logger from '../config/logger.js';

/**
 * Service handling Razorpay payments for both owner subscriptions
 * and school student fees.
 */
export class RazorpayService {
  /**
   * Create an order using owner credentials.
   * @param {object} env
   * @param {number} amount - in INR (standard rupees, will be converted to paise)
   * @param {string} currency - default INR
   * @param {object} notes - metadata
   */
  static async createOwnerOrder(env, { amount, currency = 'INR', notes = {}, receipt = null }) {
    if (env.isTest) {
      // Mock for test environment
      const mockOrderId = `order_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      return {
        id: mockOrderId,
        amount: Math.round(amount * 100),
        currency,
        receipt: receipt || `rcpt_${Date.now()}`,
        status: 'created',
      };
    }

    const instance = new Razorpay({
      key_id: env.OWNER_RAZORPAY_KEY_ID,
      key_secret: env.OWNER_RAZORPAY_KEY_SECRET,
    });

    const options = {
      amount: Math.round(amount * 100), // paise
      currency,
      receipt: receipt || `sub_${Date.now()}`,
      notes,
    };

    try {
      return await instance.orders.create(options);
    } catch (err) {
      logger.error({ statusCode: err?.statusCode, error: err?.error }, 'Owner Razorpay order creation failed');
      const desc = err?.error?.description || 'Payment gateway error';
      throw new AppError(`Payment gateway error: ${desc}`, 502);
    }
  }

  /**
   * Verify Razorpay payment signature.
   * Signature = HMAC-SHA256(order_id + "|" + payment_id, secret)
   */
  static verifyPaymentSignature({ orderId, paymentId, signature, secret }) {
    if (!orderId || !paymentId || !signature || !secret) {
      return false;
    }

    const expectedSignature = crypto
      .createHmac('sha256', secret)
      .update(`${orderId}|${paymentId}`)
      .digest('hex');

    return constantTimeCompare(expectedSignature, signature);
  }

  /**
   * Verify Razorpay webhook signature.
   * Signature = HMAC-SHA256(rawBody, webhookSecret)
   */
  static verifyWebhookSignature({ rawBody, signature, webhookSecret }) {
    if (!rawBody || !signature || !webhookSecret) {
      return false;
    }

    const expectedSignature = crypto
      .createHmac('sha256', webhookSecret)
      .update(rawBody)
      .digest('hex');

    return constantTimeCompare(expectedSignature, signature);
  }

  /**
   * Create an order using a school's own Razorpay credentials.
   */
  static async createSchoolOrder({ keyId, keySecret, amount, currency = 'INR', notes = {}, receipt = null, isTest = false }) {
    if (isTest) {
      const mockOrderId = `order_sch_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      return {
        id: mockOrderId,
        amount: Math.round(amount * 100),
        currency,
        receipt: receipt || `fee_${Date.now()}`,
        status: 'created',
      };
    }

    const instance = new Razorpay({
      key_id: keyId,
      key_secret: keySecret,
    });

    try {
      return await instance.orders.create({
        amount: Math.round(amount * 100),
        currency,
        receipt: receipt || `fee_${Date.now()}`,
        notes,
      });
    } catch (err) {
      logger.error({ statusCode: err?.statusCode, error: err?.error }, 'School Razorpay order creation failed');
      if (err?.statusCode === 401) {
        throw new AppError('School Razorpay credentials are invalid or not verified. Please ask your school admin to update Razorpay keys.', 400);
      }
      const desc = err?.error?.description || 'Payment gateway error';
      throw new AppError(`Payment gateway error: ${desc}`, 502);
    }
  }

  /**
   * Test Razorpay credentials by calling orders list with limit 1.
   */
  static async testSchoolCredentials({ keyId, keySecret }) {
    try {
      const instance = new Razorpay({
        key_id: keyId,
        key_secret: keySecret,
      });
      // Try to fetch orders list
      await instance.orders.all({ count: 1 });
      return { success: true };
    } catch (err) {
      return {
        success: false,
        message: err.error?.description || err.message || 'Failed to authenticate with Razorpay',
      };
    }
  }
}
