import { z } from 'zod';
import Exam from '../models/Exam.js';
import Mark from '../models/Mark.js';
import Student from '../models/Student.js';
import Subject from '../models/Subject.js';
import { assertCanAccessStudent } from '../utils/accessChecks.js';
import { successResponse, errorResponse } from '../utils/apiResponse.js';
import { AppError } from '../middleware/errorHandler.js';

export function createExamController() {
  return {
    // --- Exams ---
    async listExams(req, res, next) {
      try {
        const filter = req.query.classId ? { classId: req.query.classId } : {};
        const exams = await Exam.find(filter).sort('-startDate').populate('classId', 'name');
        return successResponse(res, exams);
      } catch (err) { next(err); }
    },

    async createExam(req, res, next) {
      try {
        const schema = z.object({
          name: z.string().min(1).max(100).trim(),
          classId: z.string().regex(/^[0-9a-fA-F]{24}$/),
          startDate: z.string().datetime(),
          endDate: z.string().datetime(),
          description: z.string().max(500).optional().default(''),
        }).strict();

        const data = schema.parse(req.body);
        const exam = await Exam.create({
          ...data,
          startDate: new Date(data.startDate),
          endDate: new Date(data.endDate),
          createdBy: req.user.id,
        });

        return successResponse(res, exam, 'Exam created', 201);
      } catch (err) {
        if (err instanceof z.ZodError) return res.status(400).json({ success: false, message: 'Validation error', errors: err.issues });
        next(err);
      }
    },

    // --- Marks Entry ---
    async submitMarks(req, res, next) {
      try {
        const schema = z.object({
          examId: z.string().regex(/^[0-9a-fA-F]{24}$/),
          subjectId: z.string().regex(/^[0-9a-fA-F]{24}$/),
          marks: z.array(
            z.object({
              studentId: z.string().regex(/^[0-9a-fA-F]{24}$/),
              marksObtained: z.number().min(0),
              maxMarks: z.number().min(1).default(100),
              remarks: z.string().max(200).optional().default(''),
            })
          ).min(1),
        }).strict();

        const data = schema.parse(req.body);

        const exam = await Exam.findById(data.examId);
        if (!exam) throw new AppError('Exam not found', 404);

        for (const m of data.marks) {
          if (m.marksObtained > m.maxMarks) {
            throw new AppError(`Marks obtained (${m.marksObtained}) cannot exceed max marks (${m.maxMarks})`, 400);
          }
        }

        const studentIds = [...new Set(data.marks.map((m) => m.studentId))];
        const validStudentCount = await Student.countDocuments({ _id: { $in: studentIds } });
        if (validStudentCount !== studentIds.length) {
          throw new AppError('One or more students do not belong to this school', 400);
        }

        function calculateGrade(percentage) {
          if (percentage >= 90) return 'A+';
          if (percentage >= 80) return 'A';
          if (percentage >= 70) return 'B+';
          if (percentage >= 60) return 'B';
          if (percentage >= 50) return 'C';
          if (percentage >= 35) return 'D';
          return 'F';
        }

        const ops = data.marks.map((m) => {
          const pct = (m.marksObtained / m.maxMarks) * 100;
          const grade = calculateGrade(pct);
          return {
            updateOne: {
              filter: {
                schoolId: req.schoolId,
                examId: data.examId,
                studentId: m.studentId,
                subjectId: data.subjectId,
              },
              update: {
                $set: {
                  schoolId: req.schoolId,
                  marksObtained: m.marksObtained,
                  maxMarks: m.maxMarks,
                  grade,
                  remarks: m.remarks,
                  enteredBy: req.user.id,
                },
              },
              upsert: true,
            },
          };
        });

        await Mark.bulkWrite(ops);

        return successResponse(res, { count: data.marks.length }, 'Marks saved successfully');
      } catch (err) {
        if (err instanceof z.ZodError) return res.status(400).json({ success: false, message: 'Validation error', errors: err.issues });
        next(err);
      }
    },

    // --- Student Report Card Summary ---
    async getStudentReportCard(req, res, next) {
      try {
        const { studentId, examId } = req.params;
        const student = await Student.findById(studentId).populate('classId', 'name').populate('sectionId', 'name');
        if (!student) throw new AppError('Student not found', 404);

        await assertCanAccessStudent(req.user, student._id);

        const exam = await Exam.findById(examId);
        if (!exam) throw new AppError('Exam not found', 404);

        const marks = await Mark.find({ studentId, examId }).populate('subjectId', 'name code');

        let totalObtained = 0;
        let totalMax = 0;
        for (const m of marks) {
          totalObtained += m.marksObtained;
          totalMax += m.maxMarks;
        }

        const percentage = totalMax > 0 ? Math.round((totalObtained / totalMax) * 100) : 0;

        return successResponse(res, {
          student: {
            id: student._id,
            name: student.name,
            admissionNo: student.admissionNo,
            class: student.classId?.name,
            section: student.sectionId?.name,
          },
          exam: { id: exam._id, name: exam.name },
          marks,
          summary: {
            totalObtained,
            totalMax,
            percentage,
            result: percentage >= 35 ? 'PASS' : 'FAIL',
          },
        });
      } catch (err) { next(err); }
    },

    // --- List Marks for Exam (Teacher / Admin result upload & edit) ---
    async getExamMarks(req, res, next) {
      try {
        const exam = await Exam.findById(req.params.examId);
        if (!exam) throw new AppError('Exam not found', 404);

        const filter = { examId: exam._id };
        if (req.query.subjectId) filter.subjectId = req.query.subjectId;
        const marks = await Mark.find(filter)
          .populate('studentId', 'name admissionNo rollNo classId sectionId')
          .populate('subjectId', 'name code');
        return successResponse(res, marks);
      } catch (err) { next(err); }
    },

    // --- All Exam Results for a Student ---
    async getStudentResults(req, res, next) {
      try {
        const { studentId } = req.params;
        const student = await Student.findById(studentId).populate('classId', 'name').populate('sectionId', 'name');
        if (!student) throw new AppError('Student not found', 404);

        await assertCanAccessStudent(req.user, student._id);

        const marks = await Mark.find({ studentId })
          .populate('examId', 'name startDate endDate')
          .populate('subjectId', 'name code')
          .sort('-createdAt');

        const byExam = new Map();
        for (const m of marks) {
          if (!m.examId) continue;
          const eid = m.examId._id.toString();
          if (!byExam.has(eid)) {
            byExam.set(eid, {
              exam: m.examId,
              subjects: [],
              totalObtained: 0,
              totalMax: 0,
            });
          }
          const group = byExam.get(eid);
          group.subjects.push(m);
          group.totalObtained += m.marksObtained;
          group.totalMax += m.maxMarks;
        }

        const results = Array.from(byExam.values()).map((g) => {
          const percentage = g.totalMax > 0 ? Math.round((g.totalObtained / g.totalMax) * 100) : 0;
          return {
            ...g,
            percentage,
            result: percentage >= 35 ? 'PASS' : 'FAIL',
          };
        });

        return successResponse(res, { student, results });
      } catch (err) { next(err); }
    },
  };
}
