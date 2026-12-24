import { z } from 'zod';
import AuditLog from '../models/AuditLog.js';
import { escapeRegex } from '../utils/sanitize.js';
import { successResponse, paginatedResponse } from '../utils/apiResponse.js';

export function createAuditLogController() {
  return {
    /**
     * GET /api/v1/super-admin/audit-logs
     */
    async list(req, res, next) {
      try {
        const schema = z.object({
          page: z.coerce.number().int().positive().default(1),
          limit: z.coerce.number().int().min(1).max(100).default(50),
          action: z.string().max(100).optional(),
          category: z.enum(['auth', 'user', 'school', 'payment', 'fee', 'attendance', 'settings', 'system']).optional(),
          userId: z.string().regex(/^[0-9a-fA-F]{24}$/).optional(),
          schoolId: z.string().regex(/^[0-9a-fA-F]{24}$/).optional(),
          startDate: z.string().datetime().optional(),
          endDate: z.string().datetime().optional(),
        });

        const query = schema.parse(req.query);
        const filter = {};

        if (query.action) filter.action = { $regex: escapeRegex(query.action), $options: 'i' };
        if (query.category) filter.category = query.category;
        if (query.userId) filter.userId = query.userId;
        if (query.schoolId) filter.schoolId = query.schoolId;

        if (query.startDate || query.endDate) {
          filter.createdAt = {};
          if (query.startDate) filter.createdAt.$gte = new Date(query.startDate);
          if (query.endDate) filter.createdAt.$lte = new Date(query.endDate);
        }

        const skip = (query.page - 1) * query.limit;
        const [logs, total] = await Promise.all([
          AuditLog.find(filter)
            .sort('-createdAt')
            .skip(skip)
            .limit(query.limit)
            .setOptions({ _skipTenantCheck: true }),
          AuditLog.countDocuments(filter).setOptions({ _skipTenantCheck: true }),
        ]);

        return paginatedResponse(res, logs, {
          page: query.page,
          limit: query.limit,
          total,
        });
      } catch (err) {
        if (err instanceof z.ZodError) {
          return res.status(400).json({ success: false, message: 'Validation error' });
        }
        next(err);
      }
    },
  };
}
