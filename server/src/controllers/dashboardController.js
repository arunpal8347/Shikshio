import Student from '../models/Student.js';
import Teacher from '../models/Teacher.js';
import Parent from '../models/Parent.js';
import ParentStudentLink from '../models/ParentStudentLink.js';
import Attendance from '../models/Attendance.js';
import StaffAttendance from '../models/StaffAttendance.js';
import FeePayment from '../models/FeePayment.js';
import StudentFeeAccount from '../models/StudentFeeAccount.js';
import Notice from '../models/Notice.js';
import Homework from '../models/Homework.js';
import Exam from '../models/Exam.js';
import Timetable from '../models/Timetable.js';
import School from '../models/School.js';
import SchoolPaymentSettings from '../models/SchoolPaymentSettings.js';
import { successResponse } from '../utils/apiResponse.js';

export function createDashboardController() {
  return {
    async getDashboard(req, res, next) {
      try {
        const role = req.user.role;
        const now = new Date();
        const todayStr = now.toISOString().slice(0, 10);
        const startOfToday = new Date(`${todayStr}T00:00:00.000Z`);
        const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
        const sixMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 5, 1);
        const sevenDaysAgo = new Date(startOfToday.getTime() - 6 * 24 * 60 * 60 * 1000);
        const dayNames = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
        const currentDayOfWeek = dayNames[now.getDay()];

        // Build continuous 6-month label skeleton helper
        const buildMonthlySeries = (aggRows) => {
          const map = new Map(aggRows.map((r) => [`${r._id.year}-${String(r._id.month).padStart(2, '0')}`, r.total]));
          const series = [];
          for (let i = 5; i >= 0; i -= 1) {
            const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
            const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
            series.push({
              label: d.toLocaleDateString('en-IN', { month: 'short' }),
              value: map.get(key) || 0,
            });
          }
          return series;
        };

        // 1. Super Admin or School Admin
        if (role === 'school_admin') {
          const [
            totalStudents,
            totalTeachers,
            totalParents,
            feeAccounts,
            capturedPayments,
            studentAttendanceToday,
            staffAttendanceToday,
            recentNotices,
            school,
            monthlyFeesAgg,
            attendance7Agg,
            classDistAgg,
          ] = await Promise.all([
            Student.countDocuments({ status: 'active' }),
            Teacher.countDocuments({ status: 'active' }),
            Parent.countDocuments(),
            StudentFeeAccount.aggregate([
              { $match: { schoolId: req.schoolId } },
              { $group: { _id: null, totalDue: { $sum: '$totalDue' }, totalPending: { $sum: '$balance' }, totalPaid: { $sum: '$totalPaid' } } },
            ]),
            FeePayment.aggregate([
              { $match: { schoolId: req.schoolId, status: 'captured' } },
              { $group: { _id: null, totalCollected: { $sum: '$amount' } } },
            ]),
            Attendance.aggregate([
              { $match: { schoolId: req.schoolId, date: startOfToday } },
              { $group: { _id: '$status', count: { $sum: 1 } } },
            ]),
            StaffAttendance.aggregate([
              { $match: { schoolId: req.schoolId, date: startOfToday } },
              { $group: { _id: '$status', count: { $sum: 1 } } },
            ]),
            Notice.find({ $or: [{ targetRoles: 'all' }, { targetRoles: 'school_admin' }] })
              .sort('-publishedAt')
              .limit(5),
            School.findById(req.schoolId).select('name slug status subscriptionEndsAt'),
            FeePayment.aggregate([
              { $match: { schoolId: req.schoolId, status: 'captured', createdAt: { $gte: sixMonthsAgo } } },
              {
                $group: {
                  _id: { year: { $year: '$createdAt' }, month: { $month: '$createdAt' } },
                  total: { $sum: '$amount' },
                },
              },
            ]),
            Attendance.aggregate([
              { $match: { schoolId: req.schoolId, date: { $gte: sevenDaysAgo, $lte: startOfToday } } },
              {
                $group: {
                  _id: { day: { $dateToString: { format: '%Y-%m-%d', date: '$date' } }, status: '$status' },
                  count: { $sum: 1 },
                },
              },
            ]),
            Student.aggregate([
              { $match: { schoolId: req.schoolId, status: 'active' } },
              { $group: { _id: '$classId', count: { $sum: 1 } } },
              { $lookup: { from: 'classes', localField: '_id', foreignField: '_id', as: 'cls' } },
              { $unwind: { path: '$cls', preserveNullAndEmptyArrays: true } },
              { $project: { name: { $ifNull: ['$cls.name', 'Unassigned'] }, order: { $ifNull: ['$cls.order', 999] }, count: 1 } },
              { $sort: { order: 1, name: 1 } },
              { $limit: 12 },
            ]),
          ]);

          let stdPresent = 0;
          let stdTotal = 0;
          for (const item of studentAttendanceToday) {
            stdTotal += item.count;
            if (item._id === 'present' || item._id === 'late' || item._id === 'half_day') {
              stdPresent += item.count;
            }
          }
          const studentAttendancePct = stdTotal > 0 ? Math.round((stdPresent / stdTotal) * 100) : 0;

          let staffPresent = 0;
          let staffTotal = 0;
          for (const item of staffAttendanceToday) {
            staffTotal += item.count;
            if (item._id === 'present' || item._id === 'half_day') {
              staffPresent += item.count;
            }
          }
          const staffAttendancePct = staffTotal > 0 ? Math.round((staffPresent / staffTotal) * 100) : 0;

          // Build continuous 7-day attendance rate trend
          const attDayMap = new Map();
          for (const row of attendance7Agg) {
            const cur = attDayMap.get(row._id.day) || { present: 0, total: 0 };
            cur.total += row.count;
            if (['present', 'late', 'half_day'].includes(row._id.status)) cur.present += row.count;
            attDayMap.set(row._id.day, cur);
          }
          const attendance7Days = [];
          for (let i = 6; i >= 0; i -= 1) {
            const d = new Date(startOfToday.getTime() - i * 24 * 60 * 60 * 1000);
            const key = d.toISOString().slice(0, 10);
            const stat = attDayMap.get(key) || { present: 0, total: 0 };
            attendance7Days.push({
              label: d.toLocaleDateString('en-IN', { weekday: 'short' }),
              value: stat.total > 0 ? Math.round((stat.present / stat.total) * 100) : 0,
              present: stat.present,
              total: stat.total,
            });
          }

          return successResponse(res, {
            role,
            metrics: {
              totalStudents,
              totalTeachers,
              totalParents,
              fees: {
                totalDue: feeAccounts[0]?.totalDue || 0,
                totalPending: feeAccounts[0]?.totalPending || 0,
                totalCollected: capturedPayments[0]?.totalCollected || 0,
              },
              studentAttendanceToday: { present: stdPresent, total: stdTotal, percentage: studentAttendancePct },
              staffAttendanceToday: { present: staffPresent, total: staffTotal, percentage: staffAttendancePct },
            },
            charts: {
              monthlyFeeCollection: buildMonthlySeries(monthlyFeesAgg),
              attendance7Days,
              classDistribution: classDistAgg.map((c) => ({ label: c.name, value: c.count })),
            },
            subscription: {
              status: school?.status,
              expiresAt: school?.subscriptionEndsAt,
            },
            recentNotices,
          });
        }

        // 2. Accountant
        if (role === 'accountant') {
          const [
            todayCollection,
            monthCollection,
            totalPendingAggregate,
            defaultersCount,
            recentPayments,
            monthlyFeesAgg,
            modeBreakdownAgg,
            totalCollectedAgg,
          ] = await Promise.all([
            FeePayment.aggregate([
              { $match: { schoolId: req.schoolId, status: 'captured', createdAt: { $gte: startOfToday } } },
              { $group: { _id: null, total: { $sum: '$amount' } } },
            ]),
            FeePayment.aggregate([
              { $match: { schoolId: req.schoolId, status: 'captured', createdAt: { $gte: startOfMonth } } },
              { $group: { _id: null, total: { $sum: '$amount' } } },
            ]),
            StudentFeeAccount.aggregate([
              { $match: { schoolId: req.schoolId } },
              { $group: { _id: null, totalPending: { $sum: '$balance' } } },
            ]),
            StudentFeeAccount.countDocuments({ balance: { $gt: 0 } }),
            FeePayment.find({ status: 'captured' })
              .sort('-createdAt')
              .limit(10)
              .populate('studentId', 'name admissionNo'),
            FeePayment.aggregate([
              { $match: { schoolId: req.schoolId, status: 'captured', createdAt: { $gte: sixMonthsAgo } } },
              {
                $group: {
                  _id: { year: { $year: '$createdAt' }, month: { $month: '$createdAt' } },
                  total: { $sum: '$amount' },
                },
              },
            ]),
            FeePayment.aggregate([
              { $match: { schoolId: req.schoolId, status: 'captured' } },
              { $group: { _id: '$mode', total: { $sum: '$amount' } } },
            ]),
            FeePayment.aggregate([
              { $match: { schoolId: req.schoolId, status: 'captured' } },
              { $group: { _id: null, total: { $sum: '$amount' } } },
            ]),
          ]);

          const modeColors = {
            online: '#2563eb',
            razorpay: '#2563eb',
            cash: '#10b981',
            upi: '#8b5cf6',
            cheque: '#f59e0b',
            bank_transfer: '#06b6d4',
          };

          return successResponse(res, {
            role,
            metrics: {
              todayCollection: todayCollection[0]?.total || 0,
              monthCollection: monthCollection[0]?.total || 0,
              totalPending: totalPendingAggregate[0]?.totalPending || 0,
              totalCollected: totalCollectedAgg[0]?.total || 0,
              defaultersCount,
            },
            charts: {
              monthlyFeeCollection: buildMonthlySeries(monthlyFeesAgg),
              modeBreakdown: modeBreakdownAgg.map((m) => ({
                label: String(m._id || 'Other').toUpperCase(),
                value: m.total,
                color: modeColors[String(m._id || '').toLowerCase()] || '#64748b',
              })),
            },
            recentPayments,
          });
        }

        // 3. Teacher
        if (role === 'teacher') {
          const teacher = await Teacher.findOne({ userId: req.user.id });
          if (!teacher) {
            return successResponse(res, { role, teacher: null, classes: [], todaySchedule: [], recentNotices: [] });
          }

          const [todaySchedule, recentNotices] = await Promise.all([
            Timetable.find({ teacherId: teacher._id, dayOfWeek: currentDayOfWeek })
              .populate('classId', 'name')
              .populate('sectionId', 'name')
              .populate('subjectId', 'name code')
              .sort('startTime'),
            Notice.find({ $or: [{ targetRoles: 'all' }, { targetRoles: 'teacher' }] })
              .sort('-publishedAt')
              .limit(5),
          ]);

          return successResponse(res, {
            role,
            teacher: { id: teacher._id, name: teacher.name, employeeId: teacher.employeeId },
            assignedClasses: teacher.classes || [],
            todaySchedule,
            recentNotices,
          });
        }

        // 4. Student
        if (role === 'student') {
          const student = await Student.findOne({ userId: req.user.id })
            .populate('classId', 'name')
            .populate('sectionId', 'name');

          if (!student) {
            return successResponse(res, { role, student: null });
          }

          const [
            attendanceRecords,
            feeAccount,
            homeworks,
            upcomingExams,
            todaySchedule,
            recentNotices,
            paySettings,
          ] = await Promise.all([
            Attendance.aggregate([
              { $match: { schoolId: req.schoolId, studentId: student._id } },
              { $group: { _id: '$status', count: { $sum: 1 } } },
            ]),
            StudentFeeAccount.findOne({ studentId: student._id }),
            Homework.find({ classId: student.classId._id, sectionId: student.sectionId._id, dueDate: { $gte: startOfToday } })
              .populate('subjectId', 'name code')
              .sort('dueDate')
              .limit(5),
            Exam.find({ classId: student.classId._id, endDate: { $gte: startOfToday } })
              .sort('startDate')
              .limit(5),
            Timetable.find({ classId: student.classId._id, sectionId: student.sectionId._id, dayOfWeek: currentDayOfWeek })
              .populate('subjectId', 'name code')
              .populate('teacherId', 'name')
              .sort('startTime'),
            Notice.find({ $or: [{ targetRoles: 'all' }, { targetRoles: 'student' }] })
              .sort('-publishedAt')
              .limit(5),
            SchoolPaymentSettings.findOne({}).select('isConfigured isEnabled').lean(),
          ]);

          let presentCount = 0;
          let totalMarked = 0;
          for (const item of attendanceRecords) {
            totalMarked += item.count;
            if (item._id === 'present' || item._id === 'late' || item._id === 'half_day') {
              presentCount += item.count;
            }
          }
          const attendancePercentage = totalMarked > 0 ? Math.round((presentCount / totalMarked) * 100) : 0;

          return successResponse(res, {
            role,
            onlinePaymentEnabled: Boolean(paySettings?.isConfigured && paySettings?.isEnabled !== false),
            student: {
              id: student._id,
              name: student.name,
              admissionNo: student.admissionNo,
              rollNo: student.rollNo,
              class: student.classId?.name,
              section: student.sectionId?.name,
              photoUrl: student.photoUrl || '',
              photoUpdateCount: student.photoUpdateCount || 0,
              photoMaxChanges: student.photoMaxChanges || 2,
            },
            attendance: { present: presentCount, totalDays: totalMarked, percentage: attendancePercentage },
            fees: feeAccount
              ? {
                  totalAmount: feeAccount.totalDue,
                  paidAmount: feeAccount.totalPaid,
                  pendingAmount: feeAccount.balance,
                  totalDue: feeAccount.totalDue,
                  totalPaid: feeAccount.totalPaid,
                  balance: feeAccount.balance,
                }
              : null,
            homework: homeworks,
            upcomingExams,
            todaySchedule,
            recentNotices,
          });
        }

        // 5. Parent
        if (role === 'parent') {
          const parent = await Parent.findOne({ userId: req.user.id });
          if (!parent) {
            return successResponse(res, { role, children: [], activeChild: null, recentNotices: [] });
          }

          const links = await ParentStudentLink.find({ parentId: parent._id });
          const studentIds = links.map((l) => l.studentId);
          const children = await Student.find({ _id: { $in: studentIds } })
            .populate('classId', 'name')
            .populate('sectionId', 'name');

          let activeChild = null;
          if (req.query.studentId) {
            activeChild = children.find((c) => c._id.toString() === req.query.studentId.toString()) || children[0];
          } else {
            activeChild = children[0] || null;
          }

          let childData = null;
          if (activeChild) {
            const [attendanceRecords, feeAccount, homeworks, upcomingExams, todaySchedule] = await Promise.all([
              Attendance.aggregate([
                { $match: { schoolId: req.schoolId, studentId: activeChild._id } },
                { $group: { _id: '$status', count: { $sum: 1 } } },
              ]),
              StudentFeeAccount.findOne({ studentId: activeChild._id }),
              Homework.find({ classId: activeChild.classId?._id, sectionId: activeChild.sectionId?._id, dueDate: { $gte: startOfToday } })
                .populate('subjectId', 'name code')
                .sort('dueDate')
                .limit(5),
              Exam.find({ classId: activeChild.classId?._id, endDate: { $gte: startOfToday } })
                .sort('startDate')
                .limit(5),
              Timetable.find({ classId: activeChild.classId?._id, sectionId: activeChild.sectionId?._id, dayOfWeek: currentDayOfWeek })
                .populate('subjectId', 'name code')
                .populate('teacherId', 'name')
                .sort('startTime'),
            ]);

            let presentCount = 0;
            let totalMarked = 0;
            for (const item of attendanceRecords) {
              totalMarked += item.count;
              if (item._id === 'present' || item._id === 'late' || item._id === 'half_day') {
                presentCount += item.count;
              }
            }
            const attendancePercentage = totalMarked > 0 ? Math.round((presentCount / totalMarked) * 100) : 0;

            childData = {
              student: {
                id: activeChild._id,
                name: activeChild.name,
                admissionNo: activeChild.admissionNo,
                rollNo: activeChild.rollNo,
                class: activeChild.classId?.name,
                section: activeChild.sectionId?.name,
                photoUrl: activeChild.photoUrl || '',
                photoUpdateCount: activeChild.photoUpdateCount || 0,
                photoMaxChanges: activeChild.photoMaxChanges || 2,
              },
              attendance: { present: presentCount, totalDays: totalMarked, percentage: attendancePercentage },
              fees: feeAccount
                ? {
                    totalAmount: feeAccount.totalDue,
                    paidAmount: feeAccount.totalPaid,
                    pendingAmount: feeAccount.balance,
                    totalDue: feeAccount.totalDue,
                    totalPaid: feeAccount.totalPaid,
                    balance: feeAccount.balance,
                  }
                : null,
              homework: homeworks,
              upcomingExams,
              todaySchedule,
            };
          }

          const [recentNotices, paySettings] = await Promise.all([
            Notice.find({ $or: [{ targetRoles: 'all' }, { targetRoles: 'parent' }] })
              .sort('-publishedAt')
              .limit(5),
            SchoolPaymentSettings.findOne({}).select('isConfigured isEnabled').lean(),
          ]);

          return successResponse(res, {
            role,
            onlinePaymentEnabled: Boolean(paySettings?.isConfigured && paySettings?.isEnabled !== false),
            children: children.map((c) => ({
              id: c._id,
              name: c.name,
              admissionNo: c.admissionNo,
              class: c.classId?.name,
              section: c.sectionId?.name,
            })),
            activeChild: childData,
            recentNotices,
          });
        }

        return successResponse(res, { role, message: 'Dashboard not defined for this role' });
      } catch (err) { next(err); }
    },
  };
}
