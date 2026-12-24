import argon2 from 'argon2';
import User from '../models/User.js';
import RefreshToken from '../models/RefreshToken.js';
import Student from '../models/Student.js';
import Teacher from '../models/Teacher.js';
import Parent from '../models/Parent.js';
import ParentStudentLink from '../models/ParentStudentLink.js';
import {
  generateStudentPassword,
  generateTeacherPassword,
  generateParentPassword,
} from '../services/defaultPassword.js';
import { writeAuditLog } from '../services/auditService.js';
import { successResponse, paginatedResponse } from '../utils/apiResponse.js';
import { AppError } from '../middleware/errorHandler.js';

export function createUserController(env) {
  return {
    /**
     * POST /api/v1/users/:id/reset-password
     * School Admin resets a user's password back to their deterministic default password.
     * Sets mustChangePassword = true, bumps tokenVersion, logs audit trail.
     * Admin never sees the password.
     */
    async resetPassword(req, res, next) {
      try {
        const user = await User.findById(req.params.id);
        if (!user) throw new AppError('User not found', 404);

        let defaultPassword = '';

        if (user.role === 'student') {
          const student = await Student.findOne({ userId: user._id });
          if (!student) throw new AppError('Student profile not found', 404);
          defaultPassword = generateStudentPassword(student.name, student.dob);
        } else if (user.role === 'teacher') {
          const teacher = await Teacher.findOne({ userId: user._id });
          if (!teacher) throw new AppError('Teacher profile not found', 404);
          defaultPassword = generateTeacherPassword(teacher.name, teacher.dob);
        } else if (user.role === 'parent') {
          const parent = await Parent.findOne({ userId: user._id });
          if (!parent) throw new AppError('Parent profile not found', 404);
          // Find first linked child
          const link = await ParentStudentLink.findOne({ parentId: parent._id });
          let childName = 'Child';
          if (link) {
            const child = await Student.findById(link.studentId);
            if (child) childName = child.name;
          }
          defaultPassword = generateParentPassword(parent.name, childName);
        } else if (user.role === 'school_admin' || user.role === 'accountant') {
          throw new AppError('Admin and accountant passwords cannot be reset with this button. Use super admin reset or email.', 400);
        }

        const passwordHash = await argon2.hash(defaultPassword);
        const defaultExpiry = new Date(
          Date.now() + (env.DEFAULT_PASSWORD_VALID_DAYS || 30) * 24 * 60 * 60 * 1000
        );

        user.passwordHash = passwordHash;
        user.mustChangePassword = true;
        user.defaultPasswordExpiresAt = defaultExpiry;
        user.tokenVersion += 1; // Invalidate all active sessions
        await user.save();

        // Revoke all refresh tokens so active sessions cannot silently refresh
        await RefreshToken.deleteMany({ userId: user._id });

        await writeAuditLog({
          action: 'user_password_reset_by_admin',
          category: 'auth',
          userId: req.user.id,
          userName: req.user.name,
          userRole: req.user.role,
          targetType: 'User',
          targetId: user._id,
          targetName: user.name,
          details: { role: user.role, loginId: user.loginId },
          ip: req.ip,
          requestId: req.id,
        });

        return successResponse(res, {
          userId: user._id,
          loginId: user.loginId,
          mustChangePassword: true,
          expiresAt: defaultExpiry,
        }, 'Password reset to default successfully. User will be prompted to set a new password on login.');
      } catch (err) { next(err); }
    },

    /**
     * GET /api/v1/users/never-logged-in
     * Admin dashboard widget: Users who have never logged in.
     */
    async getNeverLoggedIn(req, res, next) {
      try {
        const users = await User.find({
          status: 'active',
          mustChangePassword: true,
          lastLoginAt: null,
          role: { $in: ['student', 'teacher', 'parent'] },
        })
          .select('name role loginId mobile email defaultPasswordExpiresAt createdAt')
          .sort('-createdAt')
          .limit(100);

        return successResponse(res, users);
      } catch (err) { next(err); }
    },
  };
}
