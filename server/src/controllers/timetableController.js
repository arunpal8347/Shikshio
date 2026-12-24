import { z } from 'zod';
import Timetable from '../models/Timetable.js';
import Teacher from '../models/Teacher.js';
import { resolveStudentForUser } from '../utils/accessChecks.js';
import { successResponse } from '../utils/apiResponse.js';
import { AppError } from '../middleware/errorHandler.js';

export function createTimetableController() {
  return {
    /**
     * GET /api/v1/timetable
     * List timetable entries filtered by classId, sectionId, dayOfWeek
     */
    async list(req, res, next) {
      try {
        const filter = {};
        if (req.query.classId) filter.classId = req.query.classId;
        if (req.query.sectionId) filter.sectionId = req.query.sectionId;
        if (req.query.dayOfWeek) filter.dayOfWeek = req.query.dayOfWeek.toLowerCase();
        if (req.query.teacherId) filter.teacherId = req.query.teacherId;

        const entries = await Timetable.find(filter)
          .populate('subjectId', 'name code')
          .populate('teacherId', 'name')
          .populate('classId', 'name')
          .populate('sectionId', 'name')
          .sort('dayOfWeek startTime');

        return successResponse(res, entries);
      } catch (err) { next(err); }
    },

    /**
     * POST /api/v1/timetable
     */
    async create(req, res, next) {
      try {
        const schema = z.object({
          classId: z.string().regex(/^[0-9a-fA-F]{24}$/),
          sectionId: z.string().regex(/^[0-9a-fA-F]{24}$/),
          subjectId: z.string().regex(/^[0-9a-fA-F]{24}$/),
          teacherId: z.string().regex(/^[0-9a-fA-F]{24}$/),
          dayOfWeek: z.enum(['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']),
          startTime: z.string().regex(/^\d{2}:\d{2}$/),
          endTime: z.string().regex(/^\d{2}:\d{2}$/),
          roomNo: z.string().max(20).optional().default(''),
        }).strict();

        const data = schema.parse(req.body);
        const entry = await Timetable.create(data);

        return successResponse(res, entry, 'Timetable entry created', 201);
      } catch (err) {
        if (err instanceof z.ZodError) return res.status(400).json({ success: false, message: 'Validation error', errors: err.issues });
        next(err);
      }
    },

    /**
     * DELETE /api/v1/timetable/:id
     */
    async delete(req, res, next) {
      try {
        const entry = await Timetable.findByIdAndDelete(req.params.id);
        if (!entry) throw new AppError('Timetable entry not found', 404);
        return successResponse(res, null, 'Timetable entry deleted');
      } catch (err) { next(err); }
    },

    /**
     * GET /api/v1/timetable/my-schedule
     * Returns schedule tailored to the logged-in role
     */
    async mySchedule(req, res, next) {
      try {
        const role = req.user.role;
        let filter = {};

        if (role === 'teacher') {
          const teacher = await Teacher.findOne({ userId: req.user.id });
          if (!teacher) return successResponse(res, []);
          filter.teacherId = teacher._id;
        } else if (role === 'student' || role === 'parent') {
          const student = await resolveStudentForUser(req.user, req.query.studentId || null);
          filter.classId = student.classId;
          filter.sectionId = student.sectionId;
        }

        const entries = await Timetable.find(filter)
          .populate('subjectId', 'name code')
          .populate('teacherId', 'name')
          .populate('classId', 'name')
          .populate('sectionId', 'name')
          .sort('startTime');

        return successResponse(res, entries);
      } catch (err) { next(err); }
    },
  };
}
