import Parent from '../models/Parent.js';
import ParentStudentLink from '../models/ParentStudentLink.js';
import Student from '../models/Student.js';
import { successResponse } from '../utils/apiResponse.js';
import { AppError } from '../middleware/errorHandler.js';

export function createParentController() {
  return {
    /**
     * GET /api/v1/parents
     */
    async list(req, res, next) {
      try {
        const parents = await Parent.find({ status: 'active' }).sort('name');
        return successResponse(res, parents);
      } catch (err) { next(err); }
    },

    /**
     * GET /api/v1/parents/my-children
     * Parent switches between multiple linked children in dashboard.
     */
    async getMyChildren(req, res, next) {
      try {
        const parent = await Parent.findOne({ userId: req.user.id });
        if (!parent) throw new AppError('Parent profile not found', 404);

        const links = await ParentStudentLink.find({ parentId: parent._id });
        const studentIds = links.map((l) => l.studentId);

        const children = await Student.find({ _id: { $in: studentIds } })
          .populate('classId', 'name')
          .populate('sectionId', 'name');

        return successResponse(res, children);
      } catch (err) { next(err); }
    },

    /**
     * GET /api/v1/parents/:id/children
     * Admin view of a parent's linked children.
     */
    async getParentChildren(req, res, next) {
      try {
        const links = await ParentStudentLink.find({ parentId: req.params.id });
        const studentIds = links.map((l) => l.studentId);

        const children = await Student.find({ _id: { $in: studentIds } })
          .populate('classId', 'name')
          .populate('sectionId', 'name');

        return successResponse(res, children);
      } catch (err) { next(err); }
    },
  };
}
