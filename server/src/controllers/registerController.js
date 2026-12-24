import { z } from 'zod';
import argon2 from 'argon2';
import School from '../models/School.js';
import Plan from '../models/Plan.js';
import PlatformSettings from '../models/PlatformSettings.js';
import User from '../models/User.js';
import SubscriptionPayment from '../models/SubscriptionPayment.js';
import { slugSchema } from '../utils/slugValidator.js';
import { RazorpayService } from '../services/razorpayService.js';
import { generateSubscriptionInvoicePDF } from '../services/pdfService.js';
import { sendEmail } from '../services/emailService.js';
import { writeAuditLog } from '../services/auditService.js';
import { generateToken } from '../utils/crypto.js';
import { escapeHtml } from '../utils/sanitize.js';
import { successResponse, errorResponse } from '../utils/apiResponse.js';
import { AppError } from '../middleware/errorHandler.js';

export function createRegisterController(env) {
  return {
    /**
     * GET /api/v1/register/plans
     * Public list of active plans and effective prices.
     */
    async getPlans(req, res, next) {
      try {
        const plans = await Plan.find({ isActive: true }).sort('basePrice');
        return successResponse(res, plans.map((p) => p.toPublic()));
      } catch (err) {
        next(err);
      }
    },

    /**
     * POST /api/v1/register/check-slug
     * Check if a subdomain slug is available.
     */
    async checkSlug(req, res, next) {
      try {
        const schema = z.object({
          slug: slugSchema,
        }).strict();

        const { slug } = schema.parse(req.body);

        const existing = await School.findOne({ slug });
        if (existing) {
          return successResponse(res, { available: false, slug }, 'Subdomain is already taken');
        }

        return successResponse(res, { available: true, slug }, 'Subdomain is available');
      } catch (err) {
        if (err instanceof z.ZodError) {
          return res.status(400).json({
            success: false,
            message: err.issues[0]?.message || 'Invalid slug',
            errors: err.issues,
          });
        }
        next(err);
      }
    },

    /**
     * POST /api/v1/register/order
     * Step 1 of purchase: Validate details, calculate price server-side, create Razorpay order.
     */
    async createOrder(req, res, next) {
      try {
        const schema = z.object({
          schoolName: z.string().min(2).max(100).trim(),
          slug: slugSchema,
          adminName: z.string().min(2).max(100).trim(),
          adminEmail: z.string().email().toLowerCase().trim(),
          adminMobile: z.string().regex(/^\d{10}$/, 'Must be a 10-digit mobile number').trim(),
          address: z.string().max(200).trim().optional().default(''),
          city: z.string().max(100).trim().optional().default(''),
          state: z.string().max(100).trim().optional().default(''),
          pincode: z.string().max(10).trim().optional().default(''),
          gstNumber: z.string().max(20).trim().optional().default(''),
          planId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid plan ID'),
          amount: z.number().optional(), // Client-supplied amount is accepted but ignored (computed on server)
        }).strict();

        const data = schema.parse(req.body);

        // Check slug uniqueness
        const existingSchool = await School.findOne({ slug: data.slug });
        if (existingSchool) {
          throw new AppError('This subdomain is already taken', 409);
        }

        // Get plan and effective price (recomputed on server)
        const plan = await Plan.findOne({ _id: data.planId, isActive: true });
        if (!plan) {
          throw new AppError('Selected plan is not available', 400);
        }

        const effectiveAmount = plan.getEffectivePrice();

        // Create Razorpay order using owner's credentials
        const order = await RazorpayService.createOwnerOrder(env, {
          amount: effectiveAmount,
          currency: plan.currency || 'INR',
          notes: {
            schoolName: data.schoolName,
            slug: data.slug,
            adminEmail: data.adminEmail,
            planId: plan._id.toString(),
          },
        });

        // Store pending payment record with registration details
        const payment = await SubscriptionPayment.create({
          planId: plan._id,
          type: 'new',
          amount: effectiveAmount,
          currency: plan.currency || 'INR',
          razorpayOrderId: order.id,
          status: 'pending',
          registrationData: data,
        });

        return successResponse(res, {
          orderId: order.id,
          amount: effectiveAmount,
          currency: plan.currency || 'INR',
          keyId: env.OWNER_RAZORPAY_KEY_ID,
          plan: {
            id: plan._id,
            name: plan.name,
            durationDays: plan.durationDays,
          },
        }, 'Order created');
      } catch (err) {
        if (err instanceof z.ZodError) {
          return res.status(400).json({
            success: false,
            message: 'Validation error',
            errors: err.issues.map((i) => ({ field: i.path.join('.'), message: i.message })),
          });
        }
        next(err);
      }
    },

    /**
     * POST /api/v1/register/verify
     * Step 2 of purchase: Verify signature, activate school & school_admin.
     */
    async verifyPayment(req, res, next) {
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
        });

        if (!existingPending) {
          throw new AppError('Payment order not found or already processed', 400);
        }

        // Verify signature before claiming
        const isValidSignature = env.isTest
          ? true
          : RazorpayService.verifyPaymentSignature({
              orderId: razorpayOrderId,
              paymentId: razorpayPaymentId,
              signature: razorpaySignature,
              secret: env.OWNER_RAZORPAY_KEY_SECRET,
            });

        if (!isValidSignature) {
          await SubscriptionPayment.updateOne(
            { _id: existingPending._id, status: 'pending' },
            { $set: { status: 'failed' } }
          );
          throw new AppError('Invalid payment signature', 400);
        }

        // Atomically lock payment so concurrent verify/webhook calls cannot double-provision
        const payment = await SubscriptionPayment.findOneAndUpdate(
          { razorpayOrderId, status: 'pending' },
          { $set: { status: 'processing' } },
          { new: true }
        );
        if (!payment) {
          throw new AppError('Payment order not found or already processed', 400);
        }

        const reg = payment.registrationData;
        const plan = await Plan.findById(payment.planId);
        if (!plan) throw new AppError('Plan not found', 404);

        // Check slug again to prevent race condition
        const existingSchool = await School.findOne({ slug: reg.slug });
        if (existingSchool) {
          throw new AppError('Subdomain was claimed during payment. Please contact support.', 409);
        }

        const now = new Date();
        const endsAt = new Date(now.getTime() + plan.durationDays * 24 * 60 * 60 * 1000);
        const platform = await PlatformSettings.getGlobal();

        // Create the school
        const school = await School.create({
          name: reg.schoolName,
          slug: reg.slug,
          address: reg.address,
          city: reg.city,
          state: reg.state,
          pincode: reg.pincode,
          gstNumber: reg.gstNumber,
          phone: reg.adminMobile,
          email: reg.adminEmail,
          adminName: reg.adminName,
          adminEmail: reg.adminEmail,
          adminMobile: reg.adminMobile,
          status: 'active',
          planId: plan._id,
          planPriceAtPurchase: payment.amount,
          subscriptionStartsAt: now,
          subscriptionEndsAt: endsAt,
          absentNotificationsEnabled: platform.absentEmailEnabled,
          feeReceiptEmailEnabled: platform.feeReceiptEmailEnabled,
          feeReminderEnabled: platform.feeReminderEmailEnabled,
        });

        // Create school_admin User (logs in purely via 6-digit Gmail OTP)
        const tempPasswordHash = await argon2.hash(generateToken(24));

        const adminUser = await User.create({
          schoolId: school._id,
          role: 'school_admin',
          loginId: reg.adminEmail,
          email: reg.adminEmail,
          name: reg.adminName,
          mobile: reg.adminMobile,
          passwordHash: tempPasswordHash,
          mustChangePassword: false,
          status: 'active',
          tokenVersion: 0,
        });

        // Update payment record
        payment.schoolId = school._id;
        payment.razorpayPaymentId = razorpayPaymentId;
        payment.razorpaySignature = razorpaySignature;
        payment.status = 'captured';
        payment.verifiedAt = now;
        await payment.save();

        const schoolUrl = env.buildSchoolUrl(school.slug);
        const adminLoginUrl = `${schoolUrl}/login/admin`;

        // Send welcome email with OTP login link and setup checklist
        if (platform.authEmailEnabled || platform.subscriptionEmailEnabled) {
          sendEmail({
            to: reg.adminEmail,
            subject: `Welcome to ${env.APP_NAME} — Setup Your School Portal`,
            html: `
            <h2>Welcome to ${escapeHtml(env.APP_NAME)}!</h2>
            <p>Dear ${escapeHtml(reg.adminName)},</p>
            <p>Your school <strong>${escapeHtml(school.name)}</strong> is now live!</p>
            <p><strong>School URL:</strong> <a href="${schoolUrl}">${schoolUrl}</a><br>
            <strong>Admin OTP Email:</strong> ${escapeHtml(reg.adminEmail)}</p>
            <p><a href="${adminLoginUrl}" style="background:#2563eb;color:#fff;padding:10px 20px;text-decoration:none;border-radius:5px;">Sign In with 6-Digit Gmail OTP</a></p>
            <h3>Getting Started Checklist:</h3>
            <ol>
              <li>Open your School Admin portal and sign in with your 6-digit Gmail OTP</li>
              <li>Complete the setup wizard (logo, academic year, classes)</li>
              <li>Configure your school's Razorpay credentials for fee collection</li>
              <li>Upload students and teachers</li>
            </ol>
            <p>Need help? Contact us at ${escapeHtml(env.APP_SUPPORT_EMAIL)}.</p>
            <p>— The ${escapeHtml(env.APP_NAME)} Team (A product of ${escapeHtml(env.APP_PARENT_COMPANY)})</p>
          `,
            env,
          }).catch(() => {});
        }

        // Write audit log
        await writeAuditLog({
          action: 'school_registered',
          category: 'school',
          targetType: 'School',
          targetId: school._id,
          targetName: school.name,
          details: { slug: school.slug, plan: plan.name, amount: payment.amount },
          ip: req.ip,
          requestId: req.id,
          schoolId: school._id,
        });

        return successResponse(res, {
          school: {
            id: school._id,
            name: school.name,
            slug: school.slug,
            url: schoolUrl,
          },
          admin: {
            name: adminUser.name,
            email: adminUser.email,
          },
          subscription: {
            startsAt: school.subscriptionStartsAt,
            endsAt: school.subscriptionEndsAt,
          },
        }, 'School created successfully');
      } catch (err) {
        if (err instanceof z.ZodError) {
          return res.status(400).json({ success: false, message: 'Validation error' });
        }
        next(err);
      }
    },
  };
}
