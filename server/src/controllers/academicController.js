import { z } from 'zod';
import AcademicYear from '../models/AcademicYear.js';
import Class from '../models/Class.js';
import Section from '../models/Section.js';
import Subject from '../models/Subject.js';
import Teacher from '../models/Teacher.js';
import { successResponse, errorResponse } from '../utils/apiResponse.js';
import { AppError } from '../middleware/errorHandler.js';

export function createAcademicController() {
  return {
    // --- Academic Years ---
    async listAcademicYears(req, res, next) {
      try {
        const years = await AcademicYear.find({}).sort('-startDate');
        return successResponse(res, years);
      } catch (err) { next(err); }
    },

    async createAcademicYear(req, res, next) {
      try {
        const schema = z.object({
          name: z.string().min(1).max(50).trim(),
          startDate: z.string().datetime(),
          endDate: z.string().datetime(),
          isCurrent: z.boolean().default(false),
        }).strict();

        const data = schema.parse(req.body);

        if (data.isCurrent) {
          await AcademicYear.updateMany({}, { isCurrent: false });
        }

        const year = await AcademicYear.create({
          ...data,
          startDate: new Date(data.startDate),
          endDate: new Date(data.endDate),
          createdBy: req.user.id,
        });

        return successResponse(res, year, 'Academic year created', 201);
      } catch (err) {
        if (err instanceof z.ZodError) return res.status(400).json({ success: false, message: 'Validation error', errors: err.issues });
        next(err);
      }
    },

    async setCurrentAcademicYear(req, res, next) {
      try {
        await AcademicYear.updateMany({}, { isCurrent: false });
        const year = await AcademicYear.findByIdAndUpdate(req.params.id, { isCurrent: true }, { new: true });
        if (!year) throw new AppError('Academic year not found', 404);
        return successResponse(res, year, 'Current academic year set');
      } catch (err) { next(err); }
    },

    // --- Classes ---
    async listClasses(req, res, next) {
      try {
        const classes = await Class.find({})
          .sort('order name')
          .populate('classTeacherId', 'name')
          .populate('academicYearId', 'name');
        return successResponse(res, classes);
      } catch (err) { next(err); }
    },

    async createClass(req, res, next) {
      try {
        const schema = z.object({
          name: z.string().min(1).max(50).trim(),
          order: z.number().int().default(0),
          academicYearId: z.string().regex(/^[0-9a-fA-F]{24}$/).optional(),
          classTeacherId: z.string().regex(/^[0-9a-fA-F]{24}$/).optional(),
        }).strict();

        const data = schema.parse(req.body);
        const newClass = await Class.create({
          ...data,
          createdBy: req.user.id,
        });

        return successResponse(res, newClass, 'Class created', 201);
      } catch (err) {
        if (err instanceof z.ZodError) return res.status(400).json({ success: false, message: 'Validation error', errors: err.issues });
        next(err);
      }
    },

    // --- Sections ---
    async listSections(req, res, next) {
      try {
        const filter = req.query.classId ? { classId: req.query.classId } : {};
        const sections = await Section.find(filter)
          .sort('name')
          .populate('classTeacherId', 'name')
          .populate('classId', 'name');
        return successResponse(res, sections);
      } catch (err) { next(err); }
    },

    async createSection(req, res, next) {
      try {
        const schema = z.object({
          name: z.string().min(1).max(20).trim(),
          classId: z.string().regex(/^[0-9a-fA-F]{24}$/),
          roomNo: z.string().max(20).trim().optional().default(''),
          classTeacherId: z.string().regex(/^[0-9a-fA-F]{24}$/).optional(),
        }).strict();

        const data = schema.parse(req.body);
        const section = await Section.create({
          ...data,
          createdBy: req.user.id,
        });

        return successResponse(res, section, 'Section created', 201);
      } catch (err) {
        if (err instanceof z.ZodError) return res.status(400).json({ success: false, message: 'Validation error', errors: err.issues });
        next(err);
      }
    },

    // --- Subjects ---
    async listSubjects(req, res, next) {
      try {
        const filter = req.query.classId ? { classId: req.query.classId } : {};
        const subjects = await Subject.find(filter)
          .sort('name')
          .populate('teacherId', 'name')
          .populate('classId', 'name');
        return successResponse(res, subjects);
      } catch (err) { next(err); }
    },

    async createSubject(req, res, next) {
      try {
        const schema = z.object({
          name: z.string().min(1).max(100).trim(),
          code: z.string().max(20).trim().optional().default(''),
          classId: z.string().regex(/^[0-9a-fA-F]{24}$/).optional(),
          teacherId: z.string().regex(/^[0-9a-fA-F]{24}$/).optional(),
          isOptional: z.boolean().default(false),
        }).strict();

        const data = schema.parse(req.body);
        const subject = await Subject.create({
          ...data,
          createdBy: req.user.id,
        });

        return successResponse(res, subject, 'Subject created', 201);
      } catch (err) {
        if (err instanceof z.ZodError) return res.status(400).json({ success: false, message: 'Validation error', errors: err.issues });
        next(err);
      }
    },

    // --- Class Teacher Assignment ---
    async assignClassTeacher(req, res, next) {
      try {
        const schema = z.object({
          classTeacherId: z.string().regex(/^[0-9a-fA-F]{24}$/).nullable(),
        }).strict();
        const { classTeacherId } = schema.parse(req.body);

        const cls = await Class.findByIdAndUpdate(
          req.params.id,
          { classTeacherId },
          { new: true }
        ).populate('classTeacherId', 'name employeeId');
        if (!cls) throw new AppError('Class not found', 404);

        if (classTeacherId) {
          await Teacher.updateOne(
            { _id: classTeacherId },
            { $addToSet: { classes: cls._id } }
          );
        }

        return successResponse(res, cls, 'Class teacher updated');
      } catch (err) {
        if (err instanceof z.ZodError) return res.status(400).json({ success: false, message: 'Validation error', errors: err.issues });
        next(err);
      }
    },

    async assignSectionTeacher(req, res, next) {
      try {
        const schema = z.object({
          classTeacherId: z.string().regex(/^[0-9a-fA-F]{24}$/).nullable(),
        }).strict();
        const { classTeacherId } = schema.parse(req.body);

        const sec = await Section.findByIdAndUpdate(
          req.params.id,
          { classTeacherId },
          { new: true }
        ).populate('classTeacherId', 'name employeeId');
        if (!sec) throw new AppError('Section not found', 404);

        if (classTeacherId) {
          await Teacher.updateOne(
            { _id: classTeacherId },
            { $addToSet: { classes: sec.classId, sections: sec._id } }
          );
        }

        return successResponse(res, sec, 'Section teacher updated');
      } catch (err) {
        if (err instanceof z.ZodError) return res.status(400).json({ success: false, message: 'Validation error', errors: err.issues });
        next(err);
      }
    },
  };
}
