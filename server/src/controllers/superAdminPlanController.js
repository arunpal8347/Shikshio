import { z } from 'zod';
import Plan from '../models/Plan.js';
import { writeAuditLog } from '../services/auditService.js';
import { successResponse, errorResponse, paginatedResponse } from '../utils/apiResponse.js';
import { AppError } from '../middleware/errorHandler.js';

export function createPlanController(env) {
  return {
    /**
     * GET /api/v1/super-admin/plans
     */
    async list(req, res, next) {
      try {
        const { includeInactive } = req.query;
        const filter = includeInactive === 'true' ? {} : { isActive: true };
        const plans = await Plan.find(filter).sort('-createdAt');
        return successResponse(res, plans.map((p) => p.toPublic ? p.toPublic() : p));
      } catch (err) {
        next(err);
      }
    },

    /**
     * GET /api/v1/super-admin/plans/:id
     */
    async getById(req, res, next) {
      try {
        const plan = await Plan.findById(req.params.id);
        if (!plan) throw new AppError('Plan not found', 404);
        return successResponse(res, plan);
      } catch (err) {
        next(err);
      }
    },

    /**
     * POST /api/v1/super-admin/plans
     */
    async create(req, res, next) {
      try {
        const schema = z.object({
          name: z.string().min(1).max(100).trim(),
          basePrice: z.number().min(0),
          offerPrice: z.number().min(0).nullable().optional(),
          offerLabel: z.string().max(100).trim().optional().default(''),
          offerEndsAt: z.string().datetime().nullable().optional(),
          durationDays: z.number().int().min(1).default(365),
          isActive: z.boolean().default(true),
          features: z.array(z.string().trim()).optional().default([]),
          currency: z.string().length(3).toUpperCase().default('INR'),
        }).strict();

        const data = schema.parse(req.body);
        data.createdBy = req.user.id;

        const plan = await Plan.create(data);

        await writeAuditLog({
          action: 'plan_created',
          category: 'system',
          userId: req.user.id,
          userName: req.user.email,
          userRole: 'super_admin',
          targetType: 'Plan',
          targetId: plan._id,
          targetName: plan.name,
          details: { basePrice: plan.basePrice, offerPrice: plan.offerPrice },
          ip: req.ip,
          requestId: req.id,
        });

        return successResponse(res, plan, 'Plan created', 201);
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
     * PUT /api/v1/super-admin/plans/:id
     */
    async update(req, res, next) {
      try {
        const schema = z.object({
          name: z.string().min(1).max(100).trim().optional(),
          basePrice: z.number().min(0).optional(),
          offerPrice: z.number().min(0).nullable().optional(),
          offerLabel: z.string().max(100).trim().optional(),
          offerEndsAt: z.string().datetime().nullable().optional(),
          durationDays: z.number().int().min(1).optional(),
          isActive: z.boolean().optional(),
          features: z.array(z.string().trim()).optional(),
          currency: z.string().length(3).toUpperCase().optional(),
        }).strict();

        const data = schema.parse(req.body);
        const plan = await Plan.findById(req.params.id);
        if (!plan) throw new AppError('Plan not found', 404);

        const oldValues = {
          basePrice: plan.basePrice,
          offerPrice: plan.offerPrice,
          isActive: plan.isActive,
        };

        Object.assign(plan, data);
        await plan.save();

        await writeAuditLog({
          action: 'plan_updated',
          category: 'system',
          userId: req.user.id,
          userName: req.user.email,
          userRole: 'super_admin',
          targetType: 'Plan',
          targetId: plan._id,
          targetName: plan.name,
          details: { oldValues, newValues: data },
          ip: req.ip,
          requestId: req.id,
        });

        return successResponse(res, plan, 'Plan updated');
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
  };
}
