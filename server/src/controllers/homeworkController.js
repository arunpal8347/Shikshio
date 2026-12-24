import { z } from 'zod';
import Homework from '../models/Homework.js';
import HomeworkSubmission from '../models/HomeworkSubmission.js';
import Student from '../models/Student.js';
import Teacher from '../models/Teacher.js';
import { resolveStudentForUser } from '../utils/accessChecks.js';
import { successResponse } from '../utils/apiResponse.js';
import { AppError } from '../middleware/errorHandler.js';

export function createHomeworkController() {
  return {
    /**
     * GET /api/v1/homework
     */
    async list(req, res, next) {
      try {
        const filter = {};

        if (req.query.classId) filter.classId = req.query.classId;
        if (req.query.sectionId) filter.sectionId = req.query.sectionId;

        let studentCtx = null;
        if (req.user.role === 'student' || req.user.role === 'parent') {
          studentCtx = await resolveStudentForUser(req.user, req.query.studentId || null);
          filter.classId = studentCtx.classId;
          filter.sectionId = studentCtx.sectionId;
        }

        const homework = await Homework.find(filter)
          .sort('-dueDate')
          .populate('subjectId', 'name code')
          .populate('teacherId', 'name')
          .populate('classId', 'name')
          .populate('sectionId', 'name')
          .lean();

        // Hide correct answers for student/parent until submitted, and attach own submission
        if (studentCtx) {
          const hwIds = homework.map((h) => h._id);
          const subs = await HomeworkSubmission.find({
            homeworkId: { $in: hwIds },
            studentId: studentCtx._id,
          }).lean();
          const subMap = new Map(subs.map((s) => [s.homeworkId.toString(), s]));

          const safeHomework = homework.map((hw) => {
            const sub = subMap.get(hw._id.toString()) || null;
            const questions = (hw.questions || []).map((q) => ({
              _id: q._id,
              questionText: q.questionText,
              options: q.options,
              marks: q.marks,
              ...(sub ? { correctIndex: q.correctIndex } : {}),
            }));
            return { ...hw, questions, mySubmission: sub };
          });
          return successResponse(res, safeHomework);
        }

        return successResponse(res, homework);
      } catch (err) { next(err); }
    },

    /**
     * POST /api/v1/homework
     * Teacher or Admin creates text or MCQ homework (no image attachments).
     */
    async create(req, res, next) {
      try {
        const mcqQuestionSchema = z.object({
          questionText: z.string().min(1).max(1000).trim(),
          options: z.array(z.string().min(1).max(300).trim()).min(2).max(6),
          correctIndex: z.number().int().min(0).max(5),
          marks: z.number().int().min(1).max(100).optional().default(1),
        }).strict();

        const schema = z.object({
          classId: z.string().regex(/^[0-9a-fA-F]{24}$/),
          sectionId: z.string().regex(/^[0-9a-fA-F]{24}$/),
          subjectId: z.string().regex(/^[0-9a-fA-F]{24}$/),
          type: z.enum(['text', 'mcq']).optional().default('text'),
          title: z.string().min(1).max(200).trim(),
          description: z.string().min(1).max(5000).trim(),
          questions: z.array(mcqQuestionSchema).max(50).optional().default([]),
          dueDate: z.string().or(z.date()),
        }).strict();

        const data = schema.parse(req.body);
        if (data.type === 'mcq' && data.questions.length === 0) {
          throw new AppError('At least one MCQ question is required for MCQ homework', 400);
        }
        for (const q of data.questions) {
          if (q.correctIndex >= q.options.length) {
            throw new AppError('Invalid correct option index for MCQ question', 400);
          }
        }

        let teacherId = null;
        if (req.user.role === 'teacher') {
          const teacher = await Teacher.findOne({ userId: req.user.id });
          if (teacher) teacherId = teacher._id;
        }

        const homework = await Homework.create({
          ...data,
          teacherId,
          dueDate: new Date(data.dueDate),
          createdBy: req.user.id,
        });

        return successResponse(res, homework, 'Homework posted', 201);
      } catch (err) {
        if (err instanceof z.ZodError) return res.status(400).json({ success: false, message: 'Validation error', errors: err.issues });
        next(err);
      }
    },

    /**
     * POST /api/v1/homework/:id/submit
     * Student submits text answer or auto-graded MCQ quiz answers.
     */
    async submit(req, res, next) {
      try {
        const hw = await Homework.findById(req.params.id);
        if (!hw) throw new AppError('Homework not found', 404);

        const student = await Student.findOne({ userId: req.user.id });
        if (!student) throw new AppError('Student profile not found', 404);

        if (
          student.classId.toString() !== hw.classId.toString() ||
          student.sectionId.toString() !== hw.sectionId.toString()
        ) {
          throw new AppError('This homework is not assigned to your class/section', 403);
        }

        const schema = z.object({
          textAnswer: z.string().max(10000).trim().optional().default(''),
          answers: z.array(z.number().int().min(0)).optional().default([]),
        }).strict();

        const data = schema.parse(req.body);
        let score = null;
        let totalMarks = null;

        if (hw.type === 'mcq') {
          totalMarks = 0;
          score = 0;
          hw.questions.forEach((q, idx) => {
            const pts = q.marks || 1;
            totalMarks += pts;
            if (data.answers[idx] === q.correctIndex) {
              score += pts;
            }
          });
        } else if (!data.textAnswer) {
          throw new AppError('Please enter your text answer before submitting', 400);
        }

        const submission = await HomeworkSubmission.findOneAndUpdate(
          { homeworkId: hw._id, studentId: student._id },
          {
            $setOnInsert: { schoolId: req.schoolId },
            $set: {
              textAnswer: data.textAnswer,
              answers: data.answers,
              score,
              totalMarks,
              submittedAt: new Date(),
            },
          },
          { upsert: true, new: true }
        );

        return successResponse(res, submission, 'Homework submitted successfully');
      } catch (err) {
        if (err instanceof z.ZodError) return res.status(400).json({ success: false, message: 'Validation error', errors: err.issues });
        next(err);
      }
    },

    /**
     * GET /api/v1/homework/:id/submissions
     */
    async getSubmissions(req, res, next) {
      try {
        const hw = await Homework.findById(req.params.id);
        if (!hw) throw new AppError('Homework not found', 404);

        if (req.user.role === 'student' || req.user.role === 'parent') {
          const student = await resolveStudentForUser(req.user, req.query.studentId || null);
          const sub = await HomeworkSubmission.findOne({ homeworkId: hw._id, studentId: student._id });
          return successResponse(res, sub ? [sub] : []);
        }

        const submissions = await HomeworkSubmission.find({ homeworkId: hw._id })
          .populate('studentId', 'name admissionNo rollNo')
          .sort('-submittedAt');

        return successResponse(res, submissions);
      } catch (err) { next(err); }
    },
  };
}
