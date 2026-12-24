import { z } from 'zod';
import argon2 from 'argon2';
import Teacher from '../models/Teacher.js';
import User from '../models/User.js';
import RefreshToken from '../models/RefreshToken.js';
import { generateTeacherPassword } from '../services/defaultPassword.js';
import { writeAuditLog } from '../services/auditService.js';
import { computeNextSequenceCode } from '../utils/codeGenerator.js';
import { escapeRegex } from '../utils/sanitize.js';
import { successResponse, errorResponse, paginatedResponse } from '../utils/apiResponse.js';
import { AppError } from '../middleware/errorHandler.js';

async function buildNextEmployeeId() {
  const existing = await Teacher.find({}).select('employeeId').lean();
  return computeNextSequenceCode(existing.map((t) => t.employeeId), 'TCH-');
}

export function createTeacherController(env) {
  return {
    /**
     * GET /api/v1/teachers
     */
    async list(req, res, next) {
      try {
        const schema = z.object({
          page: z.coerce.number().int().positive().default(1),
          limit: z.coerce.number().int().min(1).max(100).default(20),
          status: z.enum(['active', 'inactive']).default('active'),
          search: z.string().max(100).optional(),
        });

        const query = schema.parse(req.query);
        const filter = { status: query.status };

        if (query.search) {
          const safeSearch = escapeRegex(query.search);
          filter.$or = [
            { name: { $regex: safeSearch, $options: 'i' } },
            { employeeId: { $regex: safeSearch, $options: 'i' } },
            { mobile: { $regex: safeSearch, $options: 'i' } },
          ];
        }

        const skip = (query.page - 1) * query.limit;
        const [teachers, total] = await Promise.all([
          Teacher.find(filter)
            .sort('name')
            .skip(skip)
            .limit(query.limit)
            .populate('subjects', 'name code')
            .populate('classes', 'name')
            .populate('sections', 'name classId'),
          Teacher.countDocuments(filter),
        ]);

        return paginatedResponse(res, teachers, { page: query.page, limit: query.limit, total });
      } catch (err) {
        if (err instanceof z.ZodError) return res.status(400).json({ success: false, message: 'Validation error', errors: err.issues });
        next(err);
      }
    },

    /**
     * GET /api/v1/teachers/:id
     */
    async getById(req, res, next) {
      try {
        const teacher = await Teacher.findById(req.params.id)
          .populate('subjects')
          .populate('classes')
          .populate('sections');

        if (!teacher) throw new AppError('Teacher not found', 404);
        return successResponse(res, teacher);
      } catch (err) { next(err); }
    },

    /**
     * POST /api/v1/teachers
     */
    async create(req, res, next) {
      try {
        const schema = z.object({
          name: z.string().min(1).max(100).trim(),
          dob: z.string().or(z.date()),
          gender: z.enum(['male', 'female', 'other']).default('female'),
          mobile: z.string().regex(/^\d{10}$/, 'Mobile must be 10 digits').trim(),
          email: z.string().email().toLowerCase().trim().optional().or(z.literal('')),
          address: z.string().max(200).trim().optional().default(''),
          employeeId: z.string().max(50).trim().optional().default(''),
          qualification: z.string().max(100).trim().optional().default(''),
          joiningDate: z.string().or(z.date()).optional(),
          subjects: z.array(z.string().regex(/^[0-9a-fA-F]{24}$/)).optional().default([]),
          classes: z.array(z.string().regex(/^[0-9a-fA-F]{24}$/)).optional().default([]),
          sections: z.array(z.string().regex(/^[0-9a-fA-F]{24}$/)).optional().default([]),
        }).strict();

        const data = schema.parse(req.body);
        const dobDate = new Date(data.dob);
        const finalEmployeeId = data.employeeId || await buildNextEmployeeId();

        // Teacher loginId is their mobile number
        const loginId = data.mobile;

        // Check if teacher user already exists in this school
        const existingUser = await User.findOne({
          role: 'teacher',
          loginId,
        }).setOptions({ _skipTenantCheck: true });

        if (existingUser) {
          throw new AppError('A teacher with this mobile number already exists', 409);
        }

        const defaultPassword = generateTeacherPassword(data.name, dobDate);
        const passwordHash = await argon2.hash(defaultPassword);

        const defaultExpiry = new Date(
          Date.now() + (env.DEFAULT_PASSWORD_VALID_DAYS || 30) * 24 * 60 * 60 * 1000
        );

        const user = await User.create({
          role: 'teacher',
          loginId,
          email: data.email || undefined,
          name: data.name,
          mobile: data.mobile,
          passwordHash,
          mustChangePassword: true,
          defaultPasswordExpiresAt: defaultExpiry,
          status: 'active',
          tokenVersion: 0,
          createdBy: req.user.id,
        });

        const teacher = await Teacher.create({
          userId: user._id,
          name: data.name,
          dob: dobDate,
          gender: data.gender,
          mobile: data.mobile,
          email: data.email || '',
          address: data.address,
          employeeId: finalEmployeeId,
          qualification: data.qualification,
          joiningDate: data.joiningDate ? new Date(data.joiningDate) : new Date(),
          subjects: data.subjects,
          classes: data.classes,
          sections: data.sections,
          status: 'active',
          createdBy: req.user.id,
        });

        user.teacherId = teacher._id;
        await user.save();

        await writeAuditLog({
          action: 'teacher_created',
          category: 'user',
          userId: req.user.id,
          userName: req.user.name,
          userRole: req.user.role,
          targetType: 'Teacher',
          targetId: teacher._id,
          targetName: teacher.name,
          details: { loginId },
          ip: req.ip,
          requestId: req.id,
        });

        return successResponse(res, {
          teacher,
          credentials: {
            loginId,
            passwordRule: 'FIRSTNAME + DDMMYYYY (e.g. SURESH10031980)',
          },
        }, 'Teacher created successfully', 201);
      } catch (err) {
        if (err instanceof z.ZodError) return res.status(400).json({ success: false, message: 'Validation error', errors: err.issues });
        next(err);
      }
    },

    /**
     * POST /api/v1/teachers/:id/mark-out
     */
    async markOut(req, res, next) {
      try {
        const schema = z.object({
          reason: z.string().min(1).max(200).trim(),
          remarks: z.string().max(500).trim().optional().default(''),
          date: z.string().or(z.date()).optional(),
        }).strict();

        const data = schema.parse(req.body);
        const teacher = await Teacher.findById(req.params.id);
        if (!teacher) throw new AppError('Teacher not found', 404);
        if (teacher.status === 'inactive') throw new AppError('Teacher is already marked out', 400);

        teacher.status = 'inactive';
        teacher.leftAt = data.date ? new Date(data.date) : new Date();
        teacher.leftReason = data.reason;
        teacher.leftRemarks = data.remarks;
        await teacher.save();

        await User.updateOne(
          { _id: teacher.userId },
          { $set: { status: 'inactive' }, $inc: { tokenVersion: 1 } }
        ).setOptions({ _skipTenantCheck: true });
        await RefreshToken.deleteMany({ userId: teacher.userId });

        await writeAuditLog({
          action: 'teacher_marked_out',
          category: 'user',
          userId: req.user.id,
          userName: req.user.name,
          userRole: req.user.role,
          targetType: 'Teacher',
          targetId: teacher._id,
          targetName: teacher.name,
          details: { reason: data.reason },
          ip: req.ip,
          requestId: req.id,
        });

        return successResponse(res, { status: 'inactive' }, 'Teacher marked out');
      } catch (err) {
        if (err instanceof z.ZodError) return res.status(400).json({ success: false, message: 'Validation error', errors: err.issues });
        next(err);
      }
    },

    /**
     * POST /api/v1/teachers/:id/reactivate
     */
    async reactivate(req, res, next) {
      try {
        const teacher = await Teacher.findById(req.params.id);
        if (!teacher) throw new AppError('Teacher not found', 404);
        if (teacher.status === 'active') throw new AppError('Teacher is already active', 400);

        teacher.status = 'active';
        teacher.leftAt = null;
        teacher.leftReason = '';
        teacher.leftRemarks = '';
        await teacher.save();

        await User.updateOne(
          { _id: teacher.userId },
          { $set: { status: 'active' } }
        ).setOptions({ _skipTenantCheck: true });

        await writeAuditLog({
          action: 'teacher_reactivated',
          category: 'user',
          userId: req.user.id,
          userName: req.user.name,
          userRole: req.user.role,
          targetType: 'Teacher',
          targetId: teacher._id,
          targetName: teacher.name,
          ip: req.ip,
          requestId: req.id,
        });

        return successResponse(res, { status: 'active' }, 'Teacher reactivated');
      } catch (err) { next(err); }
    },

    /**
     * GET /api/v1/teachers/next-employee-id
     */
    async nextEmployeeId(req, res, next) {
      try {
        const nextId = await buildNextEmployeeId();
        return successResponse(res, { nextEmployeeId: nextId });
      } catch (err) { next(err); }
    },

    /**
     * PUT /api/v1/teachers/:id
     */
    async update(req, res, next) {
      try {
        const schema = z.object({
          name: z.string().min(1).max(100).trim().optional(),
          dob: z.string().or(z.date()).optional(),
          gender: z.enum(['male', 'female', 'other']).optional(),
          mobile: z.string().regex(/^\d{10}$/, 'Mobile must be 10 digits').trim().optional(),
          email: z.string().email().toLowerCase().trim().optional().or(z.literal('')),
          address: z.string().max(200).trim().optional(),
          employeeId: z.string().max(50).trim().optional(),
          qualification: z.string().max(100).trim().optional(),
          joiningDate: z.string().or(z.date()).optional(),
          subjects: z.array(z.string().regex(/^[0-9a-fA-F]{24}$/)).optional(),
          classes: z.array(z.string().regex(/^[0-9a-fA-F]{24}$/)).optional(),
          sections: z.array(z.string().regex(/^[0-9a-fA-F]{24}$/)).optional(),
        }).strict();

        const data = schema.parse(req.body);
        const teacher = await Teacher.findById(req.params.id);
        if (!teacher) throw new AppError('Teacher not found', 404);

        const updates = { ...data, updatedBy: req.user.id };
        if (data.dob) updates.dob = new Date(data.dob);
        if (data.joiningDate) updates.joiningDate = new Date(data.joiningDate);

        if (data.mobile && data.mobile !== teacher.mobile) {
          const dupUser = await User.findOne({
            role: 'teacher',
            loginId: data.mobile,
            _id: { $ne: teacher.userId },
          }).setOptions({ _skipTenantCheck: true });
          if (dupUser) throw new AppError('Another teacher already uses this mobile number', 409);
        }

        Object.assign(teacher, updates);
        await teacher.save();

        const userUpdates = {};
        if (data.name) userUpdates.name = data.name;
        if (data.mobile) {
          userUpdates.mobile = data.mobile;
          userUpdates.loginId = data.mobile;
        }
        if (data.email !== undefined) userUpdates.email = data.email || undefined;
        if (Object.keys(userUpdates).length > 0 && teacher.userId) {
          await User.updateOne({ _id: teacher.userId }, { $set: userUpdates }).setOptions({ _skipTenantCheck: true });
        }

        await writeAuditLog({
          action: 'teacher_updated',
          category: 'user',
          userId: req.user.id,
          userName: req.user.name,
          userRole: req.user.role,
          targetType: 'Teacher',
          targetId: teacher._id,
          targetName: teacher.name,
          details: { updatedFields: Object.keys(data) },
          ip: req.ip,
          requestId: req.id,
        });

        return successResponse(res, teacher, 'Teacher updated successfully');
      } catch (err) {
        if (err instanceof z.ZodError) return res.status(400).json({ success: false, message: 'Validation error', errors: err.issues });
        next(err);
      }
    },
  };
}
