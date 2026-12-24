import { z } from 'zod';
import Attendance from '../models/Attendance.js';
import Student from '../models/Student.js';
import StaffAttendance from '../models/StaffAttendance.js';
import {
  normalizeDateToUTC,
  verifyTeacherAssignment,
  checkAttendanceLock,
  sendAbsentAlerts,
} from '../services/attendanceService.js';
import { writeAuditLog } from '../services/auditService.js';
import { assertCanAccessStudent } from '../utils/accessChecks.js';
import { successResponse, errorResponse } from '../utils/apiResponse.js';
import { AppError } from '../middleware/errorHandler.js';

export function createAttendanceController(env) {
  return {
    /**
     * POST /api/v1/attendance/mark
     * Bulk attendance submission for a class/section/date.
     * Enforces teacher assignment restrictions and lock window.
     */
    async markBulk(req, res, next) {
      try {
        const schema = z.object({
          classId: z.string().regex(/^[0-9a-fA-F]{24}$/),
          sectionId: z.string().regex(/^[0-9a-fA-F]{24}$/),
          date: z.string().or(z.date()),
          records: z.array(
            z.object({
              studentId: z.string().regex(/^[0-9a-fA-F]{24}$/),
              status: z.enum(['present', 'absent', 'late', 'half_day', 'leave']),
              remarks: z.string().max(200).optional().default(''),
            })
          ).min(1, 'At least one student record is required'),
        }).strict();

        const data = schema.parse(req.body);
        const normalizedDate = normalizeDateToUTC(data.date);

        // 1. Role-based assignment check:
        // If caller is teacher, verify they are assigned to this class/section
        if (req.user.role === 'teacher') {
          const isAssigned = await verifyTeacherAssignment({
            userId: req.user.id,
            classId: data.classId,
            sectionId: data.sectionId,
          });

          if (!isAssigned) {
            throw new AppError(
              'Access denied: You are not assigned to mark attendance for this class/section',
              403
            );
          }
        }

        // 2. Attendance Lock Check:
        // Lock edits after N days (default 7 from school settings)
        const lockDays = req.school?.attendanceLockDays ?? 7;
        checkAttendanceLock(normalizedDate, lockDays);

        // 3. Upsert attendance records with schoolId
        const absentStudentIds = [];
        const operations = data.records.map((r) => {
          if (r.status === 'absent') {
            absentStudentIds.push(r.studentId);
          }
          return {
            updateOne: {
              filter: {
                schoolId: req.schoolId,
                studentId: r.studentId,
                date: normalizedDate,
              },
              update: {
                $set: {
                  schoolId: req.schoolId,
                  classId: data.classId,
                  sectionId: data.sectionId,
                  status: r.status,
                  remarks: r.remarks,
                  markedBy: req.user.id,
                  updatedBy: req.user.id,
                },
              },
              upsert: true,
            },
          };
        });

        await Attendance.bulkWrite(operations);

        // 4. Send absent alert notifications (deduplicated)
        if (absentStudentIds.length > 0) {
          await sendAbsentAlerts({
            school: req.school,
            absentStudentIds,
            date: normalizedDate,
            env,
          });
        }

        await writeAuditLog({
          action: 'attendance_marked',
          category: 'attendance',
          userId: req.user.id,
          userName: req.user.name,
          userRole: req.user.role,
          details: {
            classId: data.classId,
            sectionId: data.sectionId,
            date: normalizedDate,
            totalStudents: data.records.length,
            absentCount: absentStudentIds.length,
          },
          ip: req.ip,
          requestId: req.id,
        });

        return successResponse(
          res,
          {
            markedCount: data.records.length,
            absentCount: absentStudentIds.length,
            date: normalizedDate,
          },
          'Attendance submitted successfully'
        );
      } catch (err) {
        if (err instanceof z.ZodError) {
          return res.status(400).json({ success: false, message: 'Validation error', errors: err.issues });
        }
        next(err);
      }
    },

    /**
     * GET /api/v1/attendance/class/:classId/section/:sectionId/date/:date
     */
    async getClassAttendance(req, res, next) {
      try {
        const { classId, sectionId, date } = req.params;
        const normalizedDate = normalizeDateToUTC(date);

        // Fetch all active students in this class/section
        const students = await Student.find({
          classId,
          sectionId,
          status: 'active',
        }).sort('rollNo name');

        // Fetch attendance records for this date
        const records = await Attendance.find({
          classId,
          sectionId,
          date: normalizedDate,
        });

        const recordMap = new Map(records.map((r) => [r.studentId.toString(), r]));

        const combined = students.map((s) => {
          const att = recordMap.get(s._id.toString());
          return {
            studentId: s._id,
            admissionNo: s.admissionNo,
            name: s.name,
            rollNo: s.rollNo,
            status: att ? att.status : 'unmarked',
            remarks: att ? att.remarks : '',
          };
        });

        return successResponse(res, {
          date: normalizedDate,
          classId,
          sectionId,
          students: combined,
        });
      } catch (err) { next(err); }
    },

    /**
     * GET /api/v1/attendance/student/:studentId
     */
    async getStudentAttendance(req, res, next) {
      try {
        const { studentId } = req.params;
        const student = await Student.findById(studentId);
        if (!student) throw new AppError('Student not found', 404);

        // Role-based ownership check
        await assertCanAccessStudent(req.user, student._id);

        const filter = { studentId };
        if (req.query.month && /^\d{4}-\d{2}$/.test(String(req.query.month))) {
          const [yr, mo] = String(req.query.month).split('-').map(Number);
          const start = new Date(Date.UTC(yr, mo - 1, 1));
          const end = new Date(Date.UTC(yr, mo, 1));
          filter.date = { $gte: start, $lt: end };
        }

        const query = Attendance.find(filter).sort('-date');
        if (!req.query.month) query.limit(100);
        const records = await query;

        const totalDays = records.length;
        const presentDays = records.filter((r) => ['present', 'late', 'half_day'].includes(r.status)).length;
        const absentDays = records.filter((r) => r.status === 'absent').length;
        const percentage = totalDays > 0 ? Math.round((presentDays / totalDays) * 100) : 100;

        return successResponse(res, {
          student: { id: student._id, name: student.name, admissionNo: student.admissionNo },
          summary: { totalDays, presentDays, absentDays, percentage },
          records,
        });
      } catch (err) { next(err); }
    },

    /**
     * GET /api/v1/attendance/defaulters
     * Students with attendance < 75%. Excludes inactive students.
     */
    async getDefaulters(req, res, next) {
      try {
        const threshold = req.query.threshold ? Number(req.query.threshold) : 75;

        // Group attendance by active students
        const activeStudents = await Student.find({ status: 'active' }).select('_id name admissionNo rollNo classId sectionId');
        const activeStudentIds = activeStudents.map((s) => s._id);

        const stats = await Attendance.aggregate([
          { $match: { studentId: { $in: activeStudentIds } } },
          {
            $group: {
              _id: '$studentId',
              totalDays: { $sum: 1 },
              presentDays: {
                $sum: {
                  $cond: [{ $in: ['$status', ['present', 'late', 'half_day']] }, 1, 0],
                },
              },
            },
          },
          {
            $project: {
              totalDays: 1,
              presentDays: 1,
              percentage: {
                $cond: [
                  { $gt: ['$totalDays', 0] },
                  { $multiply: [{ $divide: ['$presentDays', '$totalDays'] }, 100] },
                  100,
                ],
              },
            },
          },
          { $match: { percentage: { $lt: threshold }, totalDays: { $gte: 5 } } },
          { $sort: { percentage: 1 } },
        ]);

        const studentMap = new Map(activeStudents.map((s) => [s._id.toString(), s]));

        const defaulters = stats.map((item) => {
          const st = studentMap.get(item._id.toString());
          return {
            studentId: item._id,
            name: st?.name,
            admissionNo: st?.admissionNo,
            rollNo: st?.rollNo,
            totalDays: item.totalDays,
            presentDays: item.presentDays,
            percentage: Math.round(item.percentage),
          };
        });

        return successResponse(res, defaulters);
      } catch (err) { next(err); }
    },

    // --- Staff Attendance ---
    async markStaffAttendance(req, res, next) {
      try {
        const schema = z.object({
          date: z.string().or(z.date()),
          records: z.array(
            z.object({
              teacherId: z.string().regex(/^[0-9a-fA-F]{24}$/),
              status: z.enum(['present', 'absent', 'late', 'half_day', 'leave']),
              remarks: z.string().max(200).optional().default(''),
            })
          ).min(1),
        }).strict();

        const data = schema.parse(req.body);
        const normalizedDate = normalizeDateToUTC(data.date);

        const ops = data.records.map((r) => ({
          updateOne: {
            filter: { schoolId: req.schoolId, teacherId: r.teacherId, date: normalizedDate },
            update: {
              $set: {
                schoolId: req.schoolId,
                status: r.status,
                remarks: r.remarks,
                markedBy: req.user.id,
              },
            },
            upsert: true,
          },
        }));

        await StaffAttendance.bulkWrite(ops);

        return successResponse(res, null, 'Staff attendance recorded');
      } catch (err) {
        if (err instanceof z.ZodError) return res.status(400).json({ success: false, message: 'Validation error', errors: err.issues });
        next(err);
      }
    },

    async getStaffAttendance(req, res, next) {
      try {
        const normalizedDate = normalizeDateToUTC(req.params.date);
        const records = await StaffAttendance.find({ date: normalizedDate }).populate('teacherId', 'name mobile employeeId');
        return successResponse(res, records);
      } catch (err) { next(err); }
    },
  };
}
