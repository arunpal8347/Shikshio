import { z } from 'zod';
import Notice from '../models/Notice.js';
import { successResponse, paginatedResponse } from '../utils/apiResponse.js';
import { AppError } from '../middleware/errorHandler.js';

export function createNoticeController() {
  return {
    /**
     * GET /api/v1/notices
     * Returns notices filtered by targetRoles and/or targetClasses for the current user.
     */
    async list(req, res, next) {
      try {
        const role = req.user.role;
        const filter = {};

        // If not school_admin, filter by role
        if (role !== 'school_admin') {
          filter.$or = [
            { targetRoles: 'all' },
            { targetRoles: role },
          ];
        }

        const notices = await Notice.find(filter)
          .sort('-publishedAt')
          .limit(50)
          .populate('createdBy', 'name role');

        return successResponse(res, notices);
      } catch (err) { next(err); }
    },

    /**
     * POST /api/v1/notices
     */
    async create(req, res, next) {
      try {
        const schema = z.object({
          title: z.string().min(1).max(200).trim(),
          content: z.string().min(1).max(5000).trim(),
          targetRoles: z.array(z.enum(['school_admin', 'accountant', 'teacher', 'student', 'parent', 'all'])).optional().default(['all']),
          targetClasses: z.array(z.string().regex(/^[0-9a-fA-F]{24}$/)).optional().default([]),
          priority: z.enum(['low', 'normal', 'high', 'urgent']).default('normal'),
          expiresAt: z.string().datetime().optional(),
        }).strict();

        const data = schema.parse(req.body);
        const notice = await Notice.create({
          ...data,
          expiresAt: data.expiresAt ? new Date(data.expiresAt) : undefined,
          createdBy: req.user.id,
        });

        return successResponse(res, notice, 'Notice published', 201);
      } catch (err) {
        if (err instanceof z.ZodError) return res.status(400).json({ success: false, message: 'Validation error', errors: err.issues });
        next(err);
      }
    },

    /**
     * DELETE /api/v1/notices/:id
     */
    async delete(req, res, next) {
      try {
        const notice = await Notice.findByIdAndDelete(req.params.id);
        if (!notice) throw new AppError('Notice not found', 404);
        return successResponse(res, null, 'Notice deleted');
      } catch (err) { next(err); }
    },
  };
}
