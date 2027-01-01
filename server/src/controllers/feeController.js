import { z } from 'zod';
import FeeHead from '../models/FeeHead.js';
import FeeStructure from '../models/FeeStructure.js';
import Discount from '../models/Discount.js';
import StudentFeeAccount from '../models/StudentFeeAccount.js';
import FeePayment from '../models/FeePayment.js';
import Receipt from '../models/Receipt.js';
import Student from '../models/Student.js';
import Class from '../models/Class.js';
import ParentStudentLink from '../models/ParentStudentLink.js';
import Parent from '../models/Parent.js';
import SchoolPaymentSettings from '../models/SchoolPaymentSettings.js';
import {
  getNextReceiptNumber,
  getDecryptedSchoolPaymentSettings,
  generateFeeReceiptPDF,
  sendFeeReceiptEmail,
} from '../services/feeService.js';
import { RazorpayService } from '../services/razorpayService.js';
import { writeAuditLog } from '../services/auditService.js';
import { assertCanAccessStudent, resolveStudentForUser } from '../utils/accessChecks.js';
import { escapeRegex } from '../utils/sanitize.js';
import { successResponse, errorResponse, paginatedResponse } from '../utils/apiResponse.js';
import { AppError } from '../middleware/errorHandler.js';

export function createFeeController(env) {
  return {
    // --- Fee Heads ---
    async listFeeHeads(req, res, next) {
      try {
        const heads = await FeeHead.find({}).sort('name');
        return successResponse(res, heads);
      } catch (err) { next(err); }
    },

    async createFeeHead(req, res, next) {
      try {
        const schema = z.object({
          name: z.string().min(1).max(100).trim(),
          type: z.enum(['tuition', 'transport', 'exam', 'admission', 'hostel', 'library', 'activity', 'other']).default('tuition'),
          description: z.string().max(200).optional().default(''),
          isRecurring: z.boolean().default(true),
        }).strict();

        const data = schema.parse(req.body);
        const head = await FeeHead.create({ ...data, createdBy: req.user.id });
        return successResponse(res, head, 'Fee head created', 201);
      } catch (err) {
        if (err instanceof z.ZodError) return res.status(400).json({ success: false, message: 'Validation error', errors: err.issues });
        next(err);
      }
    },

    // --- Fee Structures ---
    async listFeeStructures(req, res, next) {
      try {
        const filter = {};
        if (req.query.classId) filter.classId = req.query.classId;
        const structures = await FeeStructure.find(filter)
          .sort('dueDate')
          .populate('classId', 'name')
          .populate('feeHeadId', 'name type');
        return successResponse(res, structures);
      } catch (err) { next(err); }
    },

    async createFeeStructure(req, res, next) {
      try {
        const schema = z.object({
          classId: z.string().regex(/^[0-9a-fA-F]{24}$/),
          feeHeadId: z.string().regex(/^[0-9a-fA-F]{24}$/),
          amount: z.number().min(0),
          term: z.enum(['monthly', 'quarterly', 'half_yearly', 'annual', 'one_time']).default('monthly'),
          dueDate: z.string().or(z.date()),
          gracePeriodDays: z.number().int().min(0).default(0),
          lateFeePerDay: z.number().min(0).default(0),
          flatLateFee: z.number().min(0).default(0),
          effectiveFrom: z.string().or(z.date()).optional(),
        }).strict();

        const data = schema.parse(req.body);
        const structure = await FeeStructure.create({
          ...data,
          dueDate: new Date(data.dueDate),
          effectiveFrom: data.effectiveFrom ? new Date(data.effectiveFrom) : new Date(),
          createdBy: req.user.id,
        });

        return successResponse(res, structure, 'Fee structure created', 201);
      } catch (err) {
        if (err instanceof z.ZodError) return res.status(400).json({ success: false, message: 'Validation error', errors: err.issues });
        next(err);
      }
    },

    // --- Discounts ---
    async listDiscounts(req, res, next) {
      try {
        const filter = req.query.studentId ? { studentId: req.query.studentId } : {};
        const discounts = await Discount.find(filter).populate('studentId', 'name admissionNo').populate('feeHeadId', 'name');
        return successResponse(res, discounts);
      } catch (err) { next(err); }
    },

    async createDiscount(req, res, next) {
      try {
        const schema = z.object({
          studentId: z.string().regex(/^[0-9a-fA-F]{24}$/),
          feeHeadId: z.string().regex(/^[0-9a-fA-F]{24}$/).nullable().optional(),
          name: z.string().min(1).max(100).trim(),
          type: z.enum(['percentage', 'fixed']),
          value: z.number().min(0).max(10000000),
          reason: z.string().min(1).max(500).trim(),
          validUntil: z.string().or(z.date()).nullable().optional(),
        }).strict();

        const data = schema.parse(req.body);
        if (data.type === 'percentage' && data.value > 100) {
          throw new AppError('Percentage discount cannot exceed 100%', 400);
        }
        const targetStudent = await Student.findById(data.studentId);
        if (!targetStudent) throw new AppError('Student not found', 404);
        const discount = await Discount.create({
          ...data,
          validUntil: data.validUntil ? new Date(data.validUntil) : null,
          approvedBy: req.user.id,
        });

        await writeAuditLog({
          action: 'fee_discount_granted',
          category: 'fee',
          userId: req.user.id,
          userName: req.user.name,
          userRole: req.user.role,
          targetType: 'Student',
          targetId: data.studentId,
          details: { name: data.name, type: data.type, value: data.value, reason: data.reason },
          ip: req.ip,
          requestId: req.id,
        });

        return successResponse(res, discount, 'Discount granted', 201);
      } catch (err) {
        if (err instanceof z.ZodError) return res.status(400).json({ success: false, message: 'Validation error', errors: err.issues });
        next(err);
      }
    },

    // --- Student Fee Account / Ledger ---
    async getStudentLedger(req, res, next) {
      try {
        const { studentId } = req.params;
        const student = await Student.findById(studentId).populate('classId', 'name');
        if (!student) throw new AppError('Student not found', 404);

        await assertCanAccessStudent(req.user, student._id);

        // Fetch or initialize fee account
        let account = await StudentFeeAccount.findOne({ studentId });
        if (!account) {
          account = await StudentFeeAccount.create({
            studentId,
            totalDue: 0,
            totalPaid: 0,
            balance: 0,
          });
        }

        // Fetch payments
        const payments = await FeePayment.find({ studentId, status: 'captured' }).sort('-createdAt');

        // Fetch active fee structures for class
        const structures = await FeeStructure.find({ classId: student.classId }).populate('feeHeadId', 'name type');

        // Fetch student discounts & school online payment flag
        const [discounts, paySettings] = await Promise.all([
          Discount.find({ studentId, isActive: true }),
          SchoolPaymentSettings.findOne({}).select('isConfigured isEnabled').lean(),
        ]);

        return successResponse(res, {
          student: { id: student._id, name: student.name, admissionNo: student.admissionNo, className: student.classId?.name },
          onlinePaymentEnabled: Boolean(paySettings?.isConfigured && paySettings?.isEnabled !== false),
          account,
          payments,
          structures,
          discounts,
        });
      } catch (err) { next(err); }
    },

    // Convenience endpoint for Student/Parent mobile & web
    async getMyLedger(req, res, next) {
      try {
        const student = await resolveStudentForUser(req.user, req.query.studentId || null);
        const populated = await Student.findById(student._id).populate('classId', 'name');
        let account = await StudentFeeAccount.findOne({ studentId: student._id });
        if (!account) {
          account = await StudentFeeAccount.create({
            studentId: student._id,
            totalDue: 0,
            totalPaid: 0,
            balance: 0,
          });
        }
        const [payments, structures, discounts, paySettings] = await Promise.all([
          FeePayment.find({ studentId: student._id, status: 'captured' }).sort('-createdAt'),
          FeeStructure.find({ classId: populated.classId }).populate('feeHeadId', 'name type'),
          Discount.find({ studentId: student._id, isActive: true }),
          SchoolPaymentSettings.findOne({}).select('isConfigured isEnabled').lean(),
        ]);

        return successResponse(res, {
          student: { id: populated._id, name: populated.name, admissionNo: populated.admissionNo, className: populated.classId?.name },
          onlinePaymentEnabled: Boolean(paySettings?.isConfigured && paySettings?.isEnabled !== false),
          account,
          payments,
          structures,
          discounts,
        });
      } catch (err) { next(err); }
    },

    // --- Offline Fee Payment (Admin / Accountant) ---
    async payOffline(req, res, next) {
      try {
        const schema = z.object({
          studentId: z.string().regex(/^[0-9a-fA-F]{24}$/),
          amount: z.number().positive('Amount must be positive').max(10000000),
          mode: z.enum(['cash', 'cheque', 'upi', 'bank_transfer', 'other']),
          reference: z.string().max(100).optional().default(''),
          notes: z.string().max(500).optional().default(''),
          itemizedAllocations: z.array(
            z.object({
              feeHeadId: z.string().regex(/^[0-9a-fA-F]{24}$/),
              feeHeadName: z.string().default(''),
              amount: z.number().positive().max(10000000),
            })
          ).optional().default([]),
        }).strict();

        const data = schema.parse(req.body);
        const student = await Student.findById(data.studentId).populate('classId', 'name').populate('sectionId', 'name');
        if (!student) throw new AppError('Student not found', 404);

        const { sequence, receiptNo } = await getNextReceiptNumber(req.schoolId);

        // Create FeePayment record
        const payment = await FeePayment.create({
          studentId: student._id,
          amount: data.amount,
          mode: data.mode,
          status: 'captured',
          offlineReference: data.reference,
          offlineNotes: data.notes,
          receiptNo,
          itemizedAllocations: data.itemizedAllocations,
          paidByRole: req.user.role,
          collectedBy: req.user.id,
          verifiedAt: new Date(),
        });

        // Create Receipt
        const receipt = await Receipt.create({
          receiptNo,
          sequence,
          paymentId: payment._id,
          studentId: student._id,
          studentName: student.name,
          admissionNo: student.admissionNo,
          className: student.classId?.name || '',
          sectionName: student.sectionId?.name || '',
          amount: data.amount,
          mode: data.mode,
          reference: data.reference,
          itemizedAllocations: data.itemizedAllocations,
          generatedBy: req.user.id,
        });

        payment.receiptId = receipt._id;
        await payment.save();

        // Update StudentFeeAccount
        await StudentFeeAccount.findOneAndUpdate(
          { studentId: student._id },
          {
            $inc: { totalPaid: data.amount, balance: -data.amount },
            $set: { lastPaymentDate: new Date() },
          },
          { upsert: true }
        );

        await writeAuditLog({
          action: 'offline_fee_payment_collected',
          category: 'fee',
          userId: req.user.id,
          userName: req.user.name,
          userRole: req.user.role,
          targetType: 'Student',
          targetId: student._id,
          targetName: student.name,
          details: { amount: data.amount, mode: data.mode, receiptNo },
          ip: req.ip,
          requestId: req.id,
        });

        sendFeeReceiptEmail({
          schoolId: req.schoolId,
          schoolName: req.school?.name || 'School',
          feeReceiptEmailEnabled: req.school?.feeReceiptEmailEnabled !== false,
          student,
          receipt,
          env,
        }).catch(() => {});

        return successResponse(res, {
          payment,
          receipt,
        }, 'Offline payment recorded and receipt generated', 201);
      } catch (err) {
        if (err instanceof z.ZodError) return res.status(400).json({ success: false, message: 'Validation error', errors: err.issues });
        next(err);
      }
    },

    // --- Online Fee Payment Order (Parent / Student via School's Razorpay) ---
    async createOnlineOrder(req, res, next) {
      try {
        const schema = z.object({
          studentId: z.string().regex(/^[0-9a-fA-F]{24}$/),
          amount: z.number().positive().max(10000000),
        }).strict();

        const data = schema.parse(req.body);
        const student = await Student.findById(data.studentId);
        if (!student) throw new AppError('Student not found', 404);

        await assertCanAccessStudent(req.user, student._id);

        // Decrypt school's Razorpay credentials & ensure online payment is active
        const creds = await getDecryptedSchoolPaymentSettings(req.schoolId, env);
        if (!creds || !creds.isConfigured || !creds.isEnabled) {
          throw new AppError('Online payment not enabled, please pay at school', 400);
        }

        // Create order directly on School's Razorpay account
        const order = await RazorpayService.createSchoolOrder({
          keyId: creds.keyId,
          keySecret: creds.keySecret,
          amount: data.amount,
          currency: 'INR',
          isTest: env.isTest,
          notes: {
            studentId: student._id.toString(),
            studentName: student.name,
            admissionNo: student.admissionNo,
          },
        });

        const payment = await FeePayment.create({
          studentId: student._id,
          amount: data.amount,
          mode: 'online',
          status: 'pending',
          razorpayOrderId: order.id,
          paidByRole: req.user.role,
        });

        return successResponse(res, {
          orderId: order.id,
          amount: data.amount,
          currency: 'INR',
          keyId: creds.keyId, // Key ID is public to Razorpay checkout
          paymentId: payment._id,
        }, 'Online fee order created');
      } catch (err) {
        if (err instanceof z.ZodError) return res.status(400).json({ success: false, message: 'Validation error', errors: err.issues });
        next(err);
      }
    },

    // --- Verify Online Fee Payment ---
    async verifyOnlinePayment(req, res, next) {
      try {
        const schema = z.object({
          razorpayOrderId: z.string().min(1),
          razorpayPaymentId: z.string().min(1),
          razorpaySignature: z.string().min(1),
        }).strict();

        const { razorpayOrderId, razorpayPaymentId, razorpaySignature } = schema.parse(req.body);

        const existingPending = await FeePayment.findOne({
          razorpayOrderId,
          status: 'pending',
        });

        if (!existingPending) throw new AppError('Pending payment record not found', 400);

        await assertCanAccessStudent(req.user, existingPending.studentId);

        const creds = await getDecryptedSchoolPaymentSettings(req.schoolId, env);
        if (!creds || !creds.isEnabled) throw new AppError('Online payment not enabled, please pay at school', 400);

        const isValid = env.isTest
          ? true
          : RazorpayService.verifyPaymentSignature({
              orderId: razorpayOrderId,
              paymentId: razorpayPaymentId,
              signature: razorpaySignature,
              secret: creds.keySecret,
            });

        if (!isValid) {
          await FeePayment.updateOne(
            { _id: existingPending._id, status: 'pending' },
            { $set: { status: 'failed' } }
          );
          throw new AppError('Invalid payment signature', 400);
        }

        // Atomic lock prevents 100x concurrent fee verify / double receipt & balance deduction
        const payment = await FeePayment.findOneAndUpdate(
          { _id: existingPending._id, status: 'pending' },
          { $set: { status: 'processing' } },
          { new: true }
        );
        if (!payment) throw new AppError('Pending payment record not found', 400);

        const student = await Student.findById(payment.studentId).populate('classId', 'name').populate('sectionId', 'name');
        const { sequence, receiptNo } = await getNextReceiptNumber(req.schoolId);

        payment.razorpayPaymentId = razorpayPaymentId;
        payment.razorpaySignature = razorpaySignature;
        payment.status = 'captured';
        payment.receiptNo = receiptNo;
        payment.verifiedAt = new Date();

        const receipt = await Receipt.create({
          receiptNo,
          sequence,
          paymentId: payment._id,
          studentId: student._id,
          studentName: student.name,
          admissionNo: student.admissionNo,
          className: student.classId?.name || '',
          sectionName: student.sectionId?.name || '',
          amount: payment.amount,
          mode: 'online',
          reference: razorpayPaymentId,
        });

        payment.receiptId = receipt._id;
        await payment.save();

        await StudentFeeAccount.findOneAndUpdate(
          { studentId: student._id },
          {
            $inc: { totalPaid: payment.amount, balance: -payment.amount },
            $set: { lastPaymentDate: new Date() },
          },
          { upsert: true }
        );

        sendFeeReceiptEmail({
          schoolId: req.schoolId,
          schoolName: req.school?.name || 'School',
          feeReceiptEmailEnabled: req.school?.feeReceiptEmailEnabled !== false,
          student,
          receipt,
          env,
        }).catch(() => {});

        return successResponse(res, { payment, receipt }, 'Payment verified and receipt generated');
      } catch (err) {
        if (err instanceof z.ZodError) return res.status(400).json({ success: false, message: 'Validation error' });
        next(err);
      }
    },

    // --- List Receipts (Admin / Accountant) ---
    async listReceipts(req, res, next) {
      try {
        const schema = z.object({
          page: z.coerce.number().int().positive().default(1),
          limit: z.coerce.number().int().min(1).max(100).default(25),
          search: z.string().max(100).optional(),
        });
        const query = schema.parse(req.query);
        const filter = {};
        if (query.search) {
          const safeSearch = escapeRegex(query.search);
          filter.$or = [
            { receiptNo: { $regex: safeSearch, $options: 'i' } },
            { studentName: { $regex: safeSearch, $options: 'i' } },
            { admissionNo: { $regex: safeSearch, $options: 'i' } },
          ];
        }
        const skip = (query.page - 1) * query.limit;
        const [receipts, total] = await Promise.all([
          Receipt.find(filter).sort('-createdAt').skip(skip).limit(query.limit),
          Receipt.countDocuments(filter),
        ]);
        return paginatedResponse(res, receipts, { page: query.page, limit: query.limit, total });
      } catch (err) {
        if (err instanceof z.ZodError) return res.status(400).json({ success: false, message: 'Validation error', errors: err.issues });
        next(err);
      }
    },

    // --- Download Receipt PDF ---
    async downloadReceipt(req, res, next) {
      try {
        const receipt = await Receipt.findById(req.params.id);
        if (!receipt) throw new AppError('Receipt not found', 404);

        await assertCanAccessStudent(req.user, receipt.studentId);

        const student = await Student.findById(receipt.studentId);
        const payment = await FeePayment.findById(receipt.paymentId);
        const school = req.school;

        const pdfBuffer = await generateFeeReceiptPDF({
          schoolId: school._id,
          schoolName: school.name,
          schoolLogo: school.logo,
          schoolAddress: school.address,
          schoolPhone: school.phone,
          schoolEmail: school.email,
          receipt,
          student,
          payment,
          appName: env.APP_NAME,
          parentCompany: env.APP_PARENT_COMPANY,
        });

        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename="${receipt.receiptNo}.pdf"`);
        return res.send(pdfBuffer);
      } catch (err) { next(err); }
    },

    // --- Reports ---
    async getReports(req, res, next) {
      try {
        const [totalCollections, onlineVsOffline, defaulters] = await Promise.all([
          FeePayment.aggregate([
            { $match: { status: 'captured' } },
            { $group: { _id: null, total: { $sum: '$amount' } } },
          ]),
          FeePayment.aggregate([
            { $match: { status: 'captured' } },
            { $group: { _id: '$mode', total: { $sum: '$amount' }, count: { $sum: 1 } } },
          ]),
          StudentFeeAccount.find({ balance: { $gt: 0 } })
            .populate('studentId', 'name admissionNo mobile rollNo')
            .sort('-balance')
            .limit(50),
        ]);

        return successResponse(res, {
          totalCollections: totalCollections[0]?.total || 0,
          onlineVsOffline,
          defaulters,
        });
      } catch (err) { next(err); }
    },
  };
}
