import Student from '../models/Student.js';
import Parent from '../models/Parent.js';
import ParentStudentLink from '../models/ParentStudentLink.js';
import { AppError } from '../middleware/errorHandler.js';

/**
 * Verify that the logged-in student or parent is authorized to access `studentId`.
 * School admin, accountant, and teacher are allowed at role-route level.
 */
export async function assertCanAccessStudent(user, studentId) {
  if (['school_admin', 'accountant', 'teacher'].includes(user.role)) {
    return;
  }

  if (user.role === 'student') {
    const student = await Student.findById(studentId).select('userId');
    if (!student || student.userId.toString() !== user.id.toString()) {
      throw new AppError('Access denied', 403);
    }
    return;
  }

  if (user.role === 'parent') {
    const parent = await Parent.findOne({ userId: user.id }).select('_id');
    if (!parent) throw new AppError('Access denied', 403);

    const link = await ParentStudentLink.findOne({
      parentId: parent._id,
      studentId,
    });
    if (!link) {
      throw new AppError('Access denied: not linked to this child', 403);
    }
    return;
  }

  throw new AppError('Access denied', 403);
}

/**
 * Resolve the target student for a logged-in student or parent.
 */
export async function resolveStudentForUser(user, requestedStudentId = null) {
  if (user.role === 'student') {
    const student = await Student.findOne({ userId: user.id });
    if (!student) throw new AppError('Student profile not found', 404);
    if (requestedStudentId && student._id.toString() !== requestedStudentId.toString()) {
      throw new AppError('Access denied', 403);
    }
    return student;
  }

  if (user.role === 'parent') {
    const parent = await Parent.findOne({ userId: user.id });
    if (!parent) throw new AppError('Parent profile not found', 404);

    if (requestedStudentId) {
      const link = await ParentStudentLink.findOne({
        parentId: parent._id,
        studentId: requestedStudentId,
      });
      if (!link) throw new AppError('Access denied: not linked to this child', 403);
      const student = await Student.findById(requestedStudentId);
      if (!student) throw new AppError('Student not found', 404);
      return student;
    }

    const firstLink = await ParentStudentLink.findOne({ parentId: parent._id });
    if (!firstLink) throw new AppError('No linked student found', 404);
    const student = await Student.findById(firstLink.studentId);
    if (!student) throw new AppError('Student not found', 404);
    return student;
  }

  if (requestedStudentId) {
    const student = await Student.findById(requestedStudentId);
    if (!student) throw new AppError('Student not found', 404);
    return student;
  }

  throw new AppError('Student ID is required', 400);
}
