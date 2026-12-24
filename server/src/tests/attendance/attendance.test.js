import { describe, test, expect, beforeAll, afterAll, afterEach } from '@jest/globals';
import supertest from 'supertest';
import { connectTestDB, closeTestDB, clearTestDB } from '../helpers/testDb.js';
import { createTestSchool, createTenantUser, getTestEnv } from '../helpers/factories.js';
import { loginAdminViaOtp } from '../helpers/otpAuthHelper.js';
import { createApp } from '../../app.js';
import { runWithTenant } from '../../utils/asyncLocalStorage.js';
import argon2 from 'argon2';
import Attendance from '../../models/Attendance.js';
import StaffAttendance from '../../models/StaffAttendance.js';
import NotificationLog from '../../models/NotificationLog.js';
import PlatformSettings from '../../models/PlatformSettings.js';
import Student from '../../models/Student.js';
import Teacher from '../../models/Teacher.js';
import Parent from '../../models/Parent.js';
import Class from '../../models/Class.js';
import Section from '../../models/Section.js';
import User from '../../models/User.js';

let app, request;
const env = getTestEnv();

beforeAll(async () => {
  await connectTestDB();
  app = createApp(env);
  request = supertest(app);
});

afterEach(async () => {
  await clearTestDB();
});

afterAll(async () => {
  await closeTestDB();
});

async function setupAttendanceTestEnv() {
  const school = await createTestSchool({
    slug: 'att-school',
    status: 'active',
    attendanceLockDays: 7,
    absentNotificationsEnabled: true,
  });

  let adminUser, teacher1User, teacher2User, teacher1, teacher2;
  let class1, section1A, section1B;
  let student1, student2, parent1;

  await runWithTenant({ schoolId: school._id }, async () => {
    // School Admin
    adminUser = await createTenantUser(school._id, {
      role: 'school_admin',
      loginId: 'admin@att.com',
      email: 'admin@att.com',
      passwordHash: await argon2.hash('Pass123'),
      mustChangePassword: false,
    });

    // Classes & Sections
    class1 = await Class.create({ name: 'Class 10', order: 10 });
    section1A = await Section.create({ name: 'A', classId: class1._id });
    section1B = await Section.create({ name: 'B', classId: class1._id });

    // Teacher 1 (assigned to section 1A)
    teacher1User = await createTenantUser(school._id, {
      role: 'teacher',
      loginId: '9800000001',
      name: 'Teacher One',
      passwordHash: await argon2.hash('Pass123'),
      mustChangePassword: false,
    });
    teacher1 = await Teacher.create({
      userId: teacher1User._id,
      name: 'Teacher One',
      dob: new Date('1985-05-15'),
      mobile: '9800000001',
      sections: [section1A._id],
    });
    section1A.classTeacherId = teacher1._id;
    await section1A.save();

    // Teacher 2 (not assigned to section 1A)
    teacher2User = await createTenantUser(school._id, {
      role: 'teacher',
      loginId: '9800000002',
      name: 'Teacher Two',
      passwordHash: await argon2.hash('Pass123'),
      mustChangePassword: false,
    });
    teacher2 = await Teacher.create({
      userId: teacher2User._id,
      name: 'Teacher Two',
      dob: new Date('1988-08-20'),
      mobile: '9800000002',
      sections: [section1B._id],
    });

    // Parent
    const parentUser = await createTenantUser(school._id, {
      role: 'parent',
      loginId: '9900000001',
      name: 'Parent One',
      email: 'parent1@test.com',
      passwordHash: await argon2.hash('Pass123'),
      mustChangePassword: false,
    });
    parent1 = await Parent.create({
      userId: parentUser._id,
      name: 'Parent One',
      email: 'parent1@test.com',
      mobile: '9900000001',
    });

    // Students in Section 1A
    const st1User = await createTenantUser(school._id, {
      role: 'student',
      loginId: '9700000001',
      name: 'Student One',
      passwordHash: await argon2.hash('Pass123'),
      mustChangePassword: false,
    });
    student1 = await Student.create({
      userId: st1User._id,
      admissionNo: 'ADM101',
      name: 'Student One',
      dob: new Date('2008-01-01'),
      classId: class1._id,
      sectionId: section1A._id,
      mobile: '9700000001',
      parentId: parent1._id,
      parentMobile: '9900000001',
      status: 'active',
    });

    const st2User = await createTenantUser(school._id, {
      role: 'student',
      loginId: '9700000002',
      name: 'Student Two',
      passwordHash: await argon2.hash('Pass123'),
      mustChangePassword: false,
    });
    student2 = await Student.create({
      userId: st2User._id,
      admissionNo: 'ADM102',
      name: 'Student Two',
      dob: new Date('2008-02-02'),
      classId: class1._id,
      sectionId: section1A._id,
      mobile: '9700000002',
      status: 'active',
    });
  });

  // Login tokens
  const adminLogin = await loginAdminViaOtp(request, 'att-school', 'admin@att.com');

  const teacher1Login = await request
    .post('/api/v1/auth/login')
    .set('Host', 'att-school.localhost')
    .send({ loginId: '9800000001', password: 'Pass123', role: 'teacher' });

  const teacher2Login = await request
    .post('/api/v1/auth/login')
    .set('Host', 'att-school.localhost')
    .send({ loginId: '9800000002', password: 'Pass123', role: 'teacher' });

  return {
    school,
    adminToken: adminLogin.body.data.accessToken,
    teacher1Token: teacher1Login.body.data.accessToken,
    teacher2Token: teacher2Login.body.data.accessToken,
    class1,
    section1A,
    section1B,
    student1,
    student2,
    teacher1,
    teacher2,
  };
}

describe('Phase 5: Attendance Module', () => {
  test('teacher assigned to class can mark attendance', async () => {
    const ctx = await setupAttendanceTestEnv();
    const today = new Date().toISOString().split('T')[0];

    const res = await request
      .post('/api/v1/attendance/mark')
      .set('Host', 'att-school.localhost')
      .set('Authorization', `Bearer ${ctx.teacher1Token}`)
      .send({
        classId: ctx.class1._id.toString(),
        sectionId: ctx.section1A._id.toString(),
        date: today,
        records: [
          { studentId: ctx.student1._id.toString(), status: 'present' },
          { studentId: ctx.student2._id.toString(), status: 'present' },
        ],
      });

    expect(res.status).toBe(200);
    expect(res.body.data.markedCount).toBe(2);

    // Verify records in DB
    const count = await runWithTenant({ schoolId: ctx.school._id }, async () => {
      return Attendance.countDocuments({ classId: ctx.class1._id });
    });
    expect(count).toBe(2);
  });

  test('teacher NOT assigned to class receives 403 access denied', async () => {
    const ctx = await setupAttendanceTestEnv();
    const today = new Date().toISOString().split('T')[0];

    // Teacher 2 tries to mark Section 1A
    const res = await request
      .post('/api/v1/attendance/mark')
      .set('Host', 'att-school.localhost')
      .set('Authorization', `Bearer ${ctx.teacher2Token}`)
      .send({
        classId: ctx.class1._id.toString(),
        sectionId: ctx.section1A._id.toString(),
        date: today,
        records: [
          { studentId: ctx.student1._id.toString(), status: 'present' },
        ],
      });

    expect(res.status).toBe(403);
    expect(res.body.message).toContain('not assigned');
  });

  test('attendance lock window: edits older than N days are rejected', async () => {
    const ctx = await setupAttendanceTestEnv();
    // 10 days in the past (lock is 7 days)
    const oldDate = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

    const res = await request
      .post('/api/v1/attendance/mark')
      .set('Host', 'att-school.localhost')
      .set('Authorization', `Bearer ${ctx.adminToken}`)
      .send({
        classId: ctx.class1._id.toString(),
        sectionId: ctx.section1A._id.toString(),
        date: oldDate,
        records: [
          { studentId: ctx.student1._id.toString(), status: 'present' },
        ],
      });

    expect(res.status).toBe(403);
    expect(res.body.message).toContain('locked');
  });

  test('absent notification is OFF globally by default, triggers & deduplicates when enabled by Super Admin', async () => {
    const ctx = await setupAttendanceTestEnv();
    const today = new Date().toISOString().split('T')[0];

    // 1. By default PlatformSettings.absentEmailEnabled is false -> NO absent alert log created
    const resDefault = await request
      .post('/api/v1/attendance/mark')
      .set('Host', 'att-school.localhost')
      .set('Authorization', `Bearer ${ctx.adminToken}`)
      .send({
        classId: ctx.class1._id.toString(),
        sectionId: ctx.section1A._id.toString(),
        date: today,
        records: [
          { studentId: ctx.student1._id.toString(), status: 'absent' },
        ],
      });
    expect(resDefault.status).toBe(200);

    const logsDisabled = await runWithTenant({ schoolId: ctx.school._id }, async () => {
      return NotificationLog.find({ studentId: ctx.student1._id, type: 'absent_alert' });
    });
    expect(logsDisabled.length).toBe(0);

    // 2. Super Admin enables global absentEmailEnabled
    await PlatformSettings.findOneAndUpdate(
      { key: 'global' },
      { $set: { absentEmailEnabled: true } },
      { upsert: true }
    );

    // Mark student1 as absent -> triggers 1 notification log
    const res1 = await request
      .post('/api/v1/attendance/mark')
      .set('Host', 'att-school.localhost')
      .set('Authorization', `Bearer ${ctx.adminToken}`)
      .send({
        classId: ctx.class1._id.toString(),
        sectionId: ctx.section1A._id.toString(),
        date: today,
        records: [
          { studentId: ctx.student1._id.toString(), status: 'absent' },
        ],
      });

    expect(res1.status).toBe(200);
    expect(res1.body.data.absentCount).toBe(1);

    // Verify NotificationLog entry created
    const logs1 = await runWithTenant({ schoolId: ctx.school._id }, async () => {
      return NotificationLog.find({ studentId: ctx.student1._id, type: 'absent_alert' });
    });
    expect(logs1.length).toBe(1);

    // Re-save attendance on the same day with student1 still absent
    const res2 = await request
      .post('/api/v1/attendance/mark')
      .set('Host', 'att-school.localhost')
      .set('Authorization', `Bearer ${ctx.adminToken}`)
      .send({
        classId: ctx.class1._id.toString(),
        sectionId: ctx.section1A._id.toString(),
        date: today,
        records: [
          { studentId: ctx.student1._id.toString(), status: 'absent', remarks: 'Still absent' },
        ],
      });

    expect(res2.status).toBe(200);

    // Deduplication check: NotificationLog should STILL have only 1 record!
    const logs2 = await runWithTenant({ schoolId: ctx.school._id }, async () => {
      return NotificationLog.find({ studentId: ctx.student1._id, type: 'absent_alert' });
    });
    expect(logs2.length).toBe(1);
  });

  test('marked-out students are excluded from active attendance query', async () => {
    const ctx = await setupAttendanceTestEnv();
    const today = new Date().toISOString().split('T')[0];

    // Mark student2 out
    await request
      .post(`/api/v1/students/${ctx.student2._id}/mark-out`)
      .set('Host', 'att-school.localhost')
      .set('Authorization', `Bearer ${ctx.adminToken}`)
      .send({ reason: 'transferred' });

    // Query class attendance sheet
    const res = await request
      .get(`/api/v1/attendance/class/${ctx.class1._id}/section/${ctx.section1A._id}/date/${today}`)
      .set('Host', 'att-school.localhost')
      .set('Authorization', `Bearer ${ctx.teacher1Token}`);

    expect(res.status).toBe(200);
    // Student2 should be excluded from active attendance sheet
    const studentIds = res.body.data.students.map((s) => s.studentId.toString());
    expect(studentIds).toContain(ctx.student1._id.toString());
    expect(studentIds).not.toContain(ctx.student2._id.toString());
  });

  test('staff attendance: admin can mark teacher attendance', async () => {
    const ctx = await setupAttendanceTestEnv();
    const today = new Date().toISOString().split('T')[0];

    const res = await request
      .post('/api/v1/attendance/staff')
      .set('Host', 'att-school.localhost')
      .set('Authorization', `Bearer ${ctx.adminToken}`)
      .send({
        date: today,
        records: [
          { teacherId: ctx.teacher1._id.toString(), status: 'present' },
          { teacherId: ctx.teacher2._id.toString(), status: 'late', remarks: 'Traffic delay' },
        ],
      });

    expect(res.status).toBe(200);

    // Query staff attendance
    const getRes = await request
      .get(`/api/v1/attendance/staff/date/${today}`)
      .set('Host', 'att-school.localhost')
      .set('Authorization', `Bearer ${ctx.adminToken}`);

    expect(getRes.status).toBe(200);
    expect(getRes.body.data.length).toBe(2);
  });
});
