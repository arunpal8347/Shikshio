import Attendance from '../models/Attendance.js';
import NotificationLog from '../models/NotificationLog.js';
import PlatformSettings from '../models/PlatformSettings.js';
import Student from '../models/Student.js';
import Parent from '../models/Parent.js';
import User from '../models/User.js';
import Class from '../models/Class.js';
import Section from '../models/Section.js';
import Teacher from '../models/Teacher.js';
import { sendEmail } from './emailService.js';
import { AppError } from '../middleware/errorHandler.js';
import logger from '../config/logger.js';

/**
 * Normalize any date to UTC start-of-day (00:00:00.000Z)
 */
export function normalizeDateToUTC(dateInput) {
  const d = new Date(dateInput);
  if (isNaN(d.getTime())) throw new AppError('Invalid date format', 400);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

/**
 * Verify if a teacher has permission to mark attendance for a class/section.
 */
export async function verifyTeacherAssignment({ userId, classId, sectionId }) {
  const teacher = await Teacher.findOne({ userId });
  if (!teacher) return false;

  // Check section teacher
  const section = await Section.findById(sectionId);
  if (section && section.classTeacherId && section.classTeacherId.toString() === teacher._id.toString()) {
    return true;
  }

  // Check class teacher
  const cls = await Class.findById(classId);
  if (cls && cls.classTeacherId && cls.classTeacherId.toString() === teacher._id.toString()) {
    return true;
  }

  // Check teacher.classes or teacher.sections list
  const hasClass = teacher.classes?.some((c) => c.toString() === classId.toString());
  const hasSection = teacher.sections?.some((s) => s.toString() === sectionId.toString());

  return hasClass || hasSection;
}

/**
 * Check if the date is locked for attendance edits.
 */
export function checkAttendanceLock(attendanceDate, lockDays = 7) {
  const now = new Date();
  const normalizedToday = normalizeDateToUTC(now);
  const diffTime = normalizedToday.getTime() - attendanceDate.getTime();
  const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));

  if (diffDays > lockDays) {
    throw new AppError(
      `Attendance for this date is locked. Edits are not allowed after ${lockDays} days.`,
      403
    );
  }
}

/**
 * Trigger absent notifications for students marked absent.
 * Deduplicated: only one email sent per student per day.
 */
export async function sendAbsentAlerts({ school, absentStudentIds, date, env }) {
  const platform = await PlatformSettings.getGlobal();
  if (!platform.absentEmailEnabled || !school.absentNotificationsEnabled) {
    return;
  }

  const normalizedDate = normalizeDateToUTC(date);

  for (const studentId of absentStudentIds) {
    try {
      // Deduplication check: check if already notified today
      const alreadyNotified = await NotificationLog.findOne({
        type: 'absent_alert',
        studentId,
        date: normalizedDate,
      });

      if (alreadyNotified) {
        continue; // Skip duplicate notification
      }

      const student = await Student.findById(studentId).populate('classId', 'name').populate('sectionId', 'name');
      if (!student || student.status !== 'active') continue;

      let parentEmail = null;
      let parentUser = null;

      if (student.parentId) {
        const parent = await Parent.findById(student.parentId);
        if (parent) {
          parentUser = await User.findById(parent.userId).setOptions({ _skipTenantCheck: true });
          parentEmail = parent.email || parentUser?.email;
        }
      }

      const formattedDate = normalizedDate.toLocaleDateString('en-IN', {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      });

      const safeName = String(student.name ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      const safeSchoolName = String(school.name ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      const safeClass = String(student.classId?.name ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      const safeSec = String(student.sectionId?.name ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      const safeRoll = String(student.rollNo || 'N/A').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

      const emailSubject = `Absent Alert: ${student.name} is marked absent today`;
      const emailHtml = `
        <h2>Attendance Notification</h2>
        <p>Dear Parent,</p>
        <p>This is to inform you that your child <strong>${safeName}</strong> (${safeClass} - ${safeSec}, Roll No: ${safeRoll}) was marked <strong style="color:#dc2626;">ABSENT</strong> on <strong>${formattedDate}</strong> at ${safeSchoolName}.</p>
        <p>If you believe this is an error or have not sent a leave note, please contact the school administration.</p>
        <br>
        <p>— ${safeSchoolName} Administration</p>
        <p style="font-size:12px;color:#888;">Powered by ${env.APP_NAME} (A product of ${env.APP_PARENT_COMPANY})</p>
      `;

      if (parentEmail) {
        await sendEmail({
          to: parentEmail,
          subject: emailSubject,
          html: emailHtml,
          env,
        });

        await NotificationLog.create({
          schoolId: school._id,
          type: 'absent_alert',
          recipientId: parentUser?._id,
          recipientEmail: parentEmail,
          recipientMobile: student.parentMobile,
          studentId: student._id,
          date: normalizedDate,
          status: 'sent',
          subject: emailSubject,
          message: `Marked absent on ${formattedDate}`,
        });
      } else {
        // Log notification record even if no parent email exists
        await NotificationLog.create({
          schoolId: school._id,
          type: 'absent_alert',
          recipientMobile: student.parentMobile,
          studentId: student._id,
          date: normalizedDate,
          status: 'sent',
          subject: emailSubject,
          message: `Marked absent on ${formattedDate} (no parent email on file)`,
        });
      }
    } catch (err) {
      logger.error({ err, studentId }, 'Failed to send absent alert');
      await NotificationLog.create({
        type: 'absent_alert',
        studentId,
        date: normalizedDate,
        status: 'failed',
        error: err.message,
      }).catch(() => {});
    }
  }
}
