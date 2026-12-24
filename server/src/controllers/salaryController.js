import { z } from 'zod';
import TeacherSalary from '../models/TeacherSalary.js';
import Teacher from '../models/Teacher.js';
import { writeAuditLog } from '../services/auditService.js';
import { successResponse } from '../utils/apiResponse.js';
import { AppError } from '../middleware/errorHandler.js';

export function createSalaryController() {
  return {
    /**
     * GET /api/v1/salary
     * Admin / Accountant lists monthly salary slips across all teachers.
     */
    async list(req, res, next) {
      try {
        const schema = z.object({
          month: z.coerce.number().int().min(1).max(12).optional(),
          year: z.coerce.number().int().min(2000).max(2100).optional(),
          teacherId: z.string().regex(/^[0-9a-fA-F]{24}$/).optional(),
        });
        const query = schema.parse(req.query);
        const filter = {};
        if (query.month) filter.month = query.month;
        if (query.year) filter.year = query.year;
        if (query.teacherId) filter.teacherId = query.teacherId;

        const records = await TeacherSalary.find(filter)
          .sort('-year -month -createdAt')
          .populate('teacherId', 'name employeeId mobile email');

        return successResponse(res, records);
      } catch (err) {
        if (err instanceof z.ZodError) return res.status(400).json({ success: false, message: 'Validation error', errors: err.issues });
        next(err);
      }
    },

    /**
     * POST /api/v1/salary/mark
     * Admin / Accountant marks or updates a teacher's monthly salary.
     */
    async markSalary(req, res, next) {
      try {
        const schema = z.object({
          teacherId: z.string().regex(/^[0-9a-fA-F]{24}$/),
          month: z.number().int().min(1).max(12),
          year: z.number().int().min(2000).max(2100),
          baseAmount: z.number().min(0),
          bonus: z.number().min(0).optional().default(0),
          deductions: z.number().min(0).optional().default(0),
          status: z.enum(['pending', 'paid']).default('paid'),
          mode: z.enum(['bank_transfer', 'cash', 'cheque', 'upi', 'other']).default('bank_transfer'),
          reference: z.string().max(100).trim().optional().default(''),
          remarks: z.string().max(300).trim().optional().default(''),
        }).strict();

        const data = schema.parse(req.body);
        const teacher = await Teacher.findById(data.teacherId);
        if (!teacher) throw new AppError('Teacher not found', 404);

        const netAmount = Math.max(0, data.baseAmount + data.bonus - data.deductions);

        const salary = await TeacherSalary.findOneAndUpdate(
          { teacherId: data.teacherId, month: data.month, year: data.year },
          {
            $setOnInsert: { schoolId: req.schoolId },
            $set: {
              baseAmount: data.baseAmount,
              bonus: data.bonus,
              deductions: data.deductions,
              netAmount,
              status: data.status,
              mode: data.mode,
              reference: data.reference,
              remarks: data.remarks,
              paidAt: data.status === 'paid' ? new Date() : null,
              markedBy: req.user.id,
            },
          },
          { upsert: true, new: true }
        );

        await writeAuditLog({
          action: 'teacher_salary_marked',
          category: 'payment',
          userId: req.user.id,
          userName: req.user.name,
          userRole: req.user.role,
          targetType: 'Teacher',
          targetId: teacher._id,
          targetName: teacher.name,
          details: { month: data.month, year: data.year, netAmount, status: data.status },
          ip: req.ip,
          requestId: req.id,
        });

        return successResponse(res, salary, 'Teacher salary saved', 200);
      } catch (err) {
        if (err instanceof z.ZodError) return res.status(400).json({ success: false, message: 'Validation error', errors: err.issues });
        next(err);
      }
    },

    /**
     * GET /api/v1/salary/my-slips
     * Teacher views only their own salary slips.
     */
    async mySlips(req, res, next) {
      try {
        const teacher = await Teacher.findOne({ userId: req.user.id });
        if (!teacher) throw new AppError('Teacher profile not found', 404);

        const slips = await TeacherSalary.find({ teacherId: teacher._id }).sort('-year -month');
        return successResponse(res, slips);
      } catch (err) { next(err); }
    },
  };
}
