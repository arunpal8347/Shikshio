import { z } from 'zod';
import argon2 from 'argon2';
import Student from '../models/Student.js';
import User from '../models/User.js';
import RefreshToken from '../models/RefreshToken.js';
import Parent from '../models/Parent.js';
import ParentStudentLink from '../models/ParentStudentLink.js';
import { generateStudentPassword, generateParentPassword } from '../services/defaultPassword.js';
import { writeAuditLog } from '../services/auditService.js';
import { uploadTenantImage } from '../services/mediaService.js';
import { assertCanAccessStudent } from '../utils/accessChecks.js';
import { computeNextSequenceCode } from '../utils/codeGenerator.js';
import { escapeRegex } from '../utils/sanitize.js';
import { successResponse, errorResponse, paginatedResponse } from '../utils/apiResponse.js';
import { AppError } from '../middleware/errorHandler.js';

async function buildNextAdmissionNo(school) {
  const existing = await Student.find({}).select('admissionNo').lean();
  const slugPrefix = (school?.slug || 'STU').replace(/[^a-zA-Z0-9]/g, '').slice(0, 3).toUpperCase() || 'STU';
  return computeNextSequenceCode(
    existing.map((s) => s.admissionNo),
    `${slugPrefix}-${new Date().getFullYear()}-`
  );
}

export function createStudentController(env) {
  return {
    /**
     * GET /api/v1/students
     */
    async list(req, res, next) {
      try {
        const schema = z.object({
          page: z.coerce.number().int().positive().default(1),
          limit: z.coerce.number().int().min(1).max(100).default(20),
          classId: z.string().regex(/^[0-9a-fA-F]{24}$/).optional(),
          sectionId: z.string().regex(/^[0-9a-fA-F]{24}$/).optional(),
          status: z.enum(['active', 'inactive']).default('active'),
          search: z.string().max(100).optional(),
        });

        const query = schema.parse(req.query);
        const filter = { status: query.status };

        if (query.classId) filter.classId = query.classId;
        if (query.sectionId) filter.sectionId = query.sectionId;
        if (query.search) {
          const safeSearch = escapeRegex(query.search);
          filter.$or = [
            { name: { $regex: safeSearch, $options: 'i' } },
            { admissionNo: { $regex: safeSearch, $options: 'i' } },
            { mobile: { $regex: safeSearch, $options: 'i' } },
          ];
        }

        const skip = (query.page - 1) * query.limit;
        const [students, total] = await Promise.all([
          Student.find(filter)
            .sort('name')
            .skip(skip)
            .limit(query.limit)
            .populate('classId', 'name')
            .populate('sectionId', 'name')
            .populate('userId', 'loginId')
            .populate('parentId', 'name mobile email'),
          Student.countDocuments(filter),
        ]);

        return paginatedResponse(res, students, { page: query.page, limit: query.limit, total });
      } catch (err) {
        if (err instanceof z.ZodError) return res.status(400).json({ success: false, message: 'Validation error', errors: err.issues });
        next(err);
      }
    },

    /**
     * GET /api/v1/students/:id
     */
    async getById(req, res, next) {
      try {
        const student = await Student.findById(req.params.id)
          .populate('classId')
          .populate('sectionId')
          .populate('parentId');

        if (!student) throw new AppError('Student not found', 404);

        // Security check for role ownership
        if (req.user.role === 'student') {
          if (student.userId.toString() !== req.user.id.toString()) {
            throw new AppError('Access denied', 403);
          }
        } else if (req.user.role === 'parent') {
          // Check parent-student link
          const link = await ParentStudentLink.findOne({
            studentId: student._id,
          });
          const parent = await Parent.findOne({ userId: req.user.id });
          if (!parent || !link || link.parentId.toString() !== parent._id.toString()) {
            throw new AppError('Access denied: not linked to this child', 403);
          }
        }

        return successResponse(res, student);
      } catch (err) { next(err); }
    },

    /**
     * POST /api/v1/students
     * Creates student profile, generates unique loginId with sibling handling,
     * auto-generates default password, and auto-creates/links parent.
     */
    async create(req, res, next) {
      try {
        const schema = z.object({
          admissionNo: z.string().max(50).trim().optional().default(''),
          name: z.string().min(1).max(100).trim(),
          dob: z.string().or(z.date()),
          gender: z.enum(['male', 'female', 'other']).default('male'),
          classId: z.string().regex(/^[0-9a-fA-F]{24}$/),
          sectionId: z.string().regex(/^[0-9a-fA-F]{24}$/),
          rollNo: z.string().max(20).trim().optional().default(''),
          mobile: z.string().regex(/^\d{10}$/, 'Mobile must be 10 digits').trim(),
          email: z.string().email('Invalid student email').trim().toLowerCase().optional().or(z.literal('')),
          address: z.string().max(200).trim().optional().default(''),
          bloodGroup: z.string().max(15).trim().optional().default(''),
          category: z.string().max(50).trim().optional().default('General'),
          previousSchool: z.string().max(150).trim().optional().default(''),
          parentName: z.string().min(1).max(100).trim(),
          parentMobile: z.string().regex(/^\d{10}$/, 'Parent mobile must be 10 digits').trim(),
          parentEmail: z.string().email('Invalid parent email').trim().toLowerCase().optional().or(z.literal('')),
          parentRelation: z.enum(['Father', 'Mother', 'Guardian', 'Other']).default('Father'),
        }).strict();

        const data = schema.parse(req.body);
        const dobDate = new Date(data.dob);
        const finalAdmissionNo = data.admissionNo || await buildNextAdmissionNo(req.school);

        // Check unique admissionNo
        const existingStudent = await Student.findOne({ admissionNo: finalAdmissionNo });
        if (existingStudent) throw new AppError('Admission number already exists', 409);

        // Sibling / shared-number handling for student loginId:
        // Student loginId = mobile, or mobile-2, mobile-3 if already taken
        const existingUsers = await User.find({
          role: 'student',
          loginId: new RegExp(`^${data.mobile}(-[0-9]+)?$`),
        }).setOptions({ _skipTenantCheck: true });

        let assignedLoginId = data.mobile;
        if (existingUsers.length > 0) {
          const suffixes = existingUsers
            .map((u) => {
              const match = u.loginId.match(/-(\d+)$/);
              return match ? parseInt(match[1]) : 1;
            })
            .filter((n) => !isNaN(n));
          const maxSuffix = Math.max(1, ...suffixes);
          assignedLoginId = `${data.mobile}-${maxSuffix + 1}`;
        }

        // Generate student default password: FIRSTNAME + DDMMYYYY
        const rawDefaultPassword = generateStudentPassword(data.name, dobDate);
        const passwordHash = await argon2.hash(rawDefaultPassword);

        const defaultExpiry = new Date(
          Date.now() + (env.DEFAULT_PASSWORD_VALID_DAYS || 30) * 24 * 60 * 60 * 1000
        );

        // Create student User account
        const studentUser = await User.create({
          role: 'student',
          loginId: assignedLoginId,
          name: data.name,
          mobile: data.mobile,
          passwordHash,
          mustChangePassword: true,
          defaultPasswordExpiresAt: defaultExpiry,
          status: 'active',
          tokenVersion: 0,
          createdBy: req.user.id,
        });

        // Parent auto-creation / linking:
        // One parent account per mobile number per school, linked to multiple children
        let parent = await Parent.findOne({ mobile: data.parentMobile });
        let parentUser;

        if (!parent) {
          const parentDefaultPassword = generateParentPassword(data.parentName, data.name);
          const parentPasswordHash = await argon2.hash(parentDefaultPassword);

          parentUser = await User.create({
            role: 'parent',
            loginId: data.parentMobile,
            name: data.parentName,
            mobile: data.parentMobile,
            email: data.parentEmail || '',
            passwordHash: parentPasswordHash,
            mustChangePassword: true,
            defaultPasswordExpiresAt: defaultExpiry,
            status: 'active',
            tokenVersion: 0,
            createdBy: req.user.id,
          });

          parent = await Parent.create({
            userId: parentUser._id,
            name: data.parentName,
            mobile: data.parentMobile,
            email: data.parentEmail || '',
            createdBy: req.user.id,
          });

          parentUser.parentId = parent._id;
          await parentUser.save();
        } else if (data.parentEmail && !parent.email) {
          parent.email = data.parentEmail;
          await parent.save();
        }

        // Create Student profile
        const student = await Student.create({
          userId: studentUser._id,
          admissionNo: finalAdmissionNo,
          name: data.name,
          dob: dobDate,
          gender: data.gender,
          classId: data.classId,
          sectionId: data.sectionId,
          rollNo: data.rollNo,
          mobile: data.mobile,
          email: data.email || '',
          address: data.address,
          bloodGroup: data.bloodGroup,
          category: data.category,
          previousSchool: data.previousSchool,
          parentId: parent._id,
          parentName: data.parentName,
          parentMobile: data.parentMobile,
          parentRelation: data.parentRelation,
          status: 'active',
          createdBy: req.user.id,
        });

        studentUser.studentId = student._id;
        await studentUser.save();

        // Create ParentStudentLink
        await ParentStudentLink.create({
          parentId: parent._id,
          studentId: student._id,
          relationship: data.parentRelation,
        });

        await writeAuditLog({
          action: 'student_created',
          category: 'user',
          userId: req.user.id,
          userName: req.user.name,
          userRole: req.user.role,
          targetType: 'Student',
          targetId: student._id,
          targetName: student.name,
          details: { admissionNo: student.admissionNo, loginId: assignedLoginId },
          ip: req.ip,
          requestId: req.id,
        });

        return successResponse(res, {
          student,
          credentials: {
            loginId: assignedLoginId,
            passwordRule: 'FIRSTNAME + DDMMYYYY (e.g. RAHUL15082012)',
          },
        }, 'Student created successfully', 201);
      } catch (err) {
        if (err instanceof z.ZodError) return res.status(400).json({ success: false, message: 'Validation error', errors: err.issues });
        next(err);
      }
    },

    /**
     * POST /api/v1/students/:id/mark-out
     * Marks student as left school.
     * Retains all data, invalidates tokens, inactivates user.
     * If all children of parent left, marks parent inactive.
     */
    async markOut(req, res, next) {
      try {
        const schema = z.object({
          reason: z.enum(['left_school', 'transferred', 'passed_out', 'dropped_out', 'fees_default', 'other']),
          remarks: z.string().max(500).trim().optional().default(''),
          date: z.string().or(z.date()).optional(),
        }).strict();

        const data = schema.parse(req.body);
        const student = await Student.findById(req.params.id);
        if (!student) throw new AppError('Student not found', 404);
        if (student.status === 'inactive') throw new AppError('Student is already marked out', 400);

        student.status = 'inactive';
        student.leftAt = data.date ? new Date(data.date) : new Date();
        student.leftReason = data.reason;
        student.leftRemarks = data.remarks;
        await student.save();

        // Inactivate student user and bump tokenVersion (kills active sessions)
        await User.updateOne(
          { _id: student.userId },
          { $set: { status: 'inactive' }, $inc: { tokenVersion: 1 } }
        ).setOptions({ _skipTenantCheck: true });
        await RefreshToken.deleteMany({ userId: student.userId });

        // Check if parent has any other active children
        if (student.parentId) {
          const links = await ParentStudentLink.find({ parentId: student.parentId });
          const otherStudentIds = links
            .map((l) => l.studentId)
            .filter((id) => id.toString() !== student._id.toString());

          const activeSiblings = await Student.countDocuments({
            _id: { $in: otherStudentIds },
            status: 'active',
          });

          if (activeSiblings === 0) {
            // Parent has no active children left; inactivate parent
            const parent = await Parent.findById(student.parentId);
            if (parent) {
              parent.status = 'inactive';
              await parent.save();
              await User.updateOne(
                { _id: parent.userId },
                { $set: { status: 'inactive' }, $inc: { tokenVersion: 1 } }
              ).setOptions({ _skipTenantCheck: true });
              await RefreshToken.deleteMany({ userId: parent.userId });
            }
          }
        }

        await writeAuditLog({
          action: 'student_marked_out',
          category: 'user',
          userId: req.user.id,
          userName: req.user.name,
          userRole: req.user.role,
          targetType: 'Student',
          targetId: student._id,
          targetName: student.name,
          details: { reason: data.reason, remarks: data.remarks },
          ip: req.ip,
          requestId: req.id,
        });

        return successResponse(res, { status: 'inactive' }, 'Student marked out successfully');
      } catch (err) {
        if (err instanceof z.ZodError) return res.status(400).json({ success: false, message: 'Validation error', errors: err.issues });
        next(err);
      }
    },

    /**
     * POST /api/v1/students/:id/reactivate
     */
    async reactivate(req, res, next) {
      try {
        const student = await Student.findById(req.params.id);
        if (!student) throw new AppError('Student not found', 404);
        if (student.status === 'active') throw new AppError('Student is already active', 400);

        student.status = 'active';
        student.leftAt = null;
        student.leftReason = '';
        student.leftRemarks = '';
        await student.save();

        // Reactivate user
        await User.updateOne(
          { _id: student.userId },
          { $set: { status: 'active' } }
        ).setOptions({ _skipTenantCheck: true });

        // Reactivate parent if was inactive
        if (student.parentId) {
          const parent = await Parent.findById(student.parentId);
          if (parent && parent.status === 'inactive') {
            parent.status = 'active';
            await parent.save();
            await User.updateOne(
              { _id: parent.userId },
              { $set: { status: 'active' } }
            ).setOptions({ _skipTenantCheck: true });
          }
        }

        await writeAuditLog({
          action: 'student_reactivated',
          category: 'user',
          userId: req.user.id,
          userName: req.user.name,
          userRole: req.user.role,
          targetType: 'Student',
          targetId: student._id,
          targetName: student.name,
          ip: req.ip,
          requestId: req.id,
        });

        return successResponse(res, { status: 'active' }, 'Student reactivated');
      } catch (err) { next(err); }
    },

    /**
     * GET /api/v1/students/next-admission-no
     */
    async nextAdmissionNo(req, res, next) {
      try {
        const nextAdm = await buildNextAdmissionNo(req.school);
        return successResponse(res, { nextAdmissionNo: nextAdm });
      } catch (err) { next(err); }
    },

    /**
     * PUT /api/v1/students/:id
     * Edit student & linked parent profile details.
     */
    async update(req, res, next) {
      try {
        const schema = z.object({
          admissionNo: z.string().min(1).max(50).trim().optional(),
          name: z.string().min(1).max(100).trim().optional(),
          dob: z.string().or(z.date()).optional(),
          gender: z.enum(['male', 'female', 'other']).optional(),
          classId: z.string().regex(/^[0-9a-fA-F]{24}$/).optional(),
          sectionId: z.string().regex(/^[0-9a-fA-F]{24}$/).optional(),
          rollNo: z.string().max(20).trim().optional(),
          mobile: z.string().regex(/^\d{10}$/, 'Mobile must be 10 digits').trim().optional(),
          email: z.string().email('Invalid student email').trim().toLowerCase().optional().or(z.literal('')),
          address: z.string().max(200).trim().optional(),
          bloodGroup: z.string().max(15).trim().optional(),
          category: z.string().max(50).trim().optional(),
          previousSchool: z.string().max(150).trim().optional(),
          parentName: z.string().min(1).max(100).trim().optional(),
          parentMobile: z.string().regex(/^\d{10}$/, 'Parent mobile must be 10 digits').trim().optional(),
          parentEmail: z.string().email('Invalid parent email').trim().toLowerCase().optional().or(z.literal('')),
          parentRelation: z.enum(['Father', 'Mother', 'Guardian', 'Other']).optional(),
        }).strict();

        const data = schema.parse(req.body);
        const student = await Student.findById(req.params.id);
        if (!student) throw new AppError('Student not found', 404);

        if (data.admissionNo && data.admissionNo !== student.admissionNo) {
          const dup = await Student.findOne({ admissionNo: data.admissionNo, _id: { $ne: student._id } });
          if (dup) throw new AppError('Admission number already exists', 409);
        }

        const updates = { ...data, updatedBy: req.user.id };
        if (data.dob) updates.dob = new Date(data.dob);
        delete updates.parentEmail;

        Object.assign(student, updates);
        await student.save();

        // Sync linked Student User
        const userUpdates = {};
        if (data.name) userUpdates.name = data.name;
        if (data.mobile) userUpdates.mobile = data.mobile;
        if (data.email !== undefined) userUpdates.email = data.email || undefined;
        if (Object.keys(userUpdates).length > 0 && student.userId) {
          await User.updateOne({ _id: student.userId }, { $set: userUpdates }).setOptions({ _skipTenantCheck: true });
        }

        // Sync linked Parent profile
        if (student.parentId) {
          const parentUpdates = {};
          if (data.parentName) parentUpdates.name = data.parentName;
          if (data.parentMobile) parentUpdates.mobile = data.parentMobile;
          if (data.parentEmail !== undefined) parentUpdates.email = data.parentEmail;
          if (Object.keys(parentUpdates).length > 0) {
            await Parent.updateOne({ _id: student.parentId }, { $set: parentUpdates });
          }
        }

        await writeAuditLog({
          action: 'student_updated',
          category: 'user',
          userId: req.user.id,
          userName: req.user.name,
          userRole: req.user.role,
          targetType: 'Student',
          targetId: student._id,
          targetName: student.name,
          details: { updatedFields: Object.keys(data) },
          ip: req.ip,
          requestId: req.id,
        });

        return successResponse(res, student, 'Student updated successfully');
      } catch (err) {
        if (err instanceof z.ZodError) return res.status(400).json({ success: false, message: 'Validation error', errors: err.issues });
        next(err);
      }
    },

    /**
     * POST /api/v1/students/promote
     * Academic-year bulk promotion to next class/section or mark graduating students passed out.
     */
    async promote(req, res, next) {
      try {
        const schema = z.object({
          fromClassId: z.string().regex(/^[0-9a-fA-F]{24}$/),
          fromSectionId: z.string().regex(/^[0-9a-fA-F]{24}$/).optional(),
          toClassId: z.string().regex(/^[0-9a-fA-F]{24}$/),
          toSectionId: z.string().regex(/^[0-9a-fA-F]{24}$/),
          passOutStudentIds: z.array(z.string().regex(/^[0-9a-fA-F]{24}$/)).optional().default([]),
        }).strict();

        const data = schema.parse(req.body);
        const filter = { classId: data.fromClassId, status: 'active' };
        if (data.fromSectionId) filter.sectionId = data.fromSectionId;

        const candidates = await Student.find(filter);
        if (candidates.length === 0) {
          throw new AppError('No active students found in source class/section', 400);
        }

        const passOutSet = new Set(data.passOutStudentIds);
        const toPassOut = candidates.filter((s) => passOutSet.has(s._id.toString())).map((s) => s._id);
        const toPromote = candidates.filter((s) => !passOutSet.has(s._id.toString())).map((s) => s._id);

        if (toPromote.length > 0) {
          await Student.updateMany(
            { _id: { $in: toPromote } },
            { $set: { classId: data.toClassId, sectionId: data.toSectionId, updatedBy: req.user.id } }
          );
        }

        if (toPassOut.length > 0) {
          const passStudents = await Student.find({ _id: { $in: toPassOut } });
          await Student.updateMany(
            { _id: { $in: toPassOut } },
            { $set: { status: 'inactive', leftAt: new Date(), leftReason: 'passed_out', updatedBy: req.user.id } }
          );
          const uIds = passStudents.map((s) => s.userId).filter(Boolean);
          if (uIds.length > 0) {
            await User.updateMany(
              { _id: { $in: uIds } },
              { $set: { status: 'inactive' }, $inc: { tokenVersion: 1 } }
            ).setOptions({ _skipTenantCheck: true });
            await RefreshToken.deleteMany({ userId: { $in: uIds } });
          }
        }

        await writeAuditLog({
          action: 'students_promoted',
          category: 'academic',
          userId: req.user.id,
          userName: req.user.name,
          userRole: req.user.role,
          details: {
            fromClassId: data.fromClassId,
            toClassId: data.toClassId,
            promotedCount: toPromote.length,
            passedOutCount: toPassOut.length,
          },
          ip: req.ip,
          requestId: req.id,
        });

        return successResponse(
          res,
          { promotedCount: toPromote.length, passedOutCount: toPassOut.length },
          `Promoted ${toPromote.length} student(s), marked ${toPassOut.length} as passed out`
        );
      } catch (err) {
        if (err instanceof z.ZodError) return res.status(400).json({ success: false, message: 'Validation error', errors: err.issues });
        next(err);
      }
    },

    /**
     * POST /api/v1/students/:id/photo
     * Upload/replace student profile photo (for online ID cards).
     * Students/parents are capped at photoMaxChanges (default 2) so they cannot change endlessly;
     * old image is automatically deleted from Cloudinary/disk.
     */
    async uploadPhoto(req, res, next) {
      try {
        const student = await Student.findById(req.params.id);
        if (!student) throw new AppError('Student not found', 404);

        // Allow school_admin, owning student, or linked parent only
        if (!['school_admin', 'student', 'parent'].includes(req.user.role)) {
          throw new AppError('Access denied', 403);
        }
        await assertCanAccessStudent(req.user, student._id);

        if (!req.file?.buffer) {
          throw new AppError('Photo image file is required', 400);
        }

        const isSelfOrParent = req.user.role === 'student' || req.user.role === 'parent';
        const maxChanges = student.photoMaxChanges || 2;
        let updatedCount = student.photoUpdateCount || 0;

        if (isSelfOrParent) {
          // Atomic slot claim prevents concurrent uploads bypassing the max change cap
          const claimed = await Student.findOneAndUpdate(
            {
              _id: student._id,
              $or: [
                { photoUpdateCount: { $exists: false } },
                { photoUpdateCount: { $lt: maxChanges } },
              ],
            },
            { $inc: { photoUpdateCount: 1 } },
            { new: true }
          );
          if (!claimed) {
            throw new AppError(
              `Photo change limit (${maxChanges}) reached. Contact your school admin to update or unlock.`,
              403
            );
          }
          updatedCount = claimed.photoUpdateCount;
        }

        let uploaded;
        try {
          uploaded = await uploadTenantImage({
            buffer: req.file.buffer,
            schoolId: req.schoolId,
            folder: 'students',
            oldPublicId: student.photoPublicId,
            env,
          });
        } catch (uploadErr) {
          if (isSelfOrParent) {
            await Student.updateOne({ _id: student._id }, { $inc: { photoUpdateCount: -1 } });
          }
          throw uploadErr;
        }

        await Student.updateOne(
          { _id: student._id },
          {
            $set: {
              photoUrl: uploaded.url,
              photoPublicId: uploaded.publicId,
              updatedBy: req.user.id,
            },
          }
        );

        await writeAuditLog({
          action: 'student_photo_updated',
          category: 'user',
          userId: req.user.id,
          userName: req.user.name,
          userRole: req.user.role,
          targetType: 'Student',
          targetId: student._id,
          targetName: student.name,
          details: { photoUpdateCount: updatedCount },
          ip: req.ip,
          requestId: req.id,
        });

        return successResponse(res, {
          photoUrl: uploaded.url,
          photoUpdateCount: updatedCount,
          photoMaxChanges: maxChanges,
        }, 'Profile photo updated successfully');
      } catch (err) {
        next(err);
      }
    },

    /**
     * POST /api/v1/students/:id/unlock-photo
     * Admin resets student's photo change count so they can upload again.
     */
    async unlockPhoto(req, res, next) {
      try {
        const student = await Student.findById(req.params.id);
        if (!student) throw new AppError('Student not found', 404);

        student.photoUpdateCount = 0;
        student.updatedBy = req.user.id;
        await student.save();

        return successResponse(res, { photoUpdateCount: 0 }, 'Student photo change limit reset');
      } catch (err) {
        next(err);
      }
    },
  };
}
