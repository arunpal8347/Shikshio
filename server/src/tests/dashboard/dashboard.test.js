import { describe, test, expect, beforeAll, afterAll, afterEach } from '@jest/globals';
import supertest from 'supertest';
import { connectTestDB, closeTestDB, clearTestDB } from '../helpers/testDb.js';
import { createTestSchool, createTenantUser, getTestEnv } from '../helpers/factories.js';
import { loginAdminViaOtp } from '../helpers/otpAuthHelper.js';
import { createApp } from '../../app.js';
import { runWithTenant } from '../../utils/asyncLocalStorage.js';
import argon2 from 'argon2';
import School from '../../models/School.js';
import User from '../../models/User.js';
import Student from '../../models/Student.js';
import Teacher from '../../models/Teacher.js';
import Parent from '../../models/Parent.js';
import ParentStudentLink from '../../models/ParentStudentLink.js';
import Class from '../../models/Class.js';
import Section from '../../models/Section.js';
import Subject from '../../models/Subject.js';
import AcademicYear from '../../models/AcademicYear.js';
import Notice from '../../models/Notice.js';
import Homework from '../../models/Homework.js';
import Exam from '../../models/Exam.js';
import Mark from '../../models/Mark.js';
import Timetable from '../../models/Timetable.js';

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

async function setupPhase7TestEnv() {
  const school = await createTestSchool({ slug: 'dash-school', status: 'active' });

  let adminUser, teacherUser, studentUser, parentUser, accountantUser;
  let academicYear, cls, sec, subject, teacher, student, parent;

  await runWithTenant({ schoolId: school._id }, async () => {
    // 1. Academic Structure
    academicYear = await AcademicYear.create({ name: '2026-2027', startDate: new Date('2026-04-01'), endDate: new Date('2027-03-31'), isCurrent: true });
    cls = await Class.create({ name: 'Grade 10', academicYearId: academicYear._id });
    sec = await Section.create({ name: 'A', classId: cls._id, capacity: 40 });
    subject = await Subject.create({ name: 'Mathematics', code: 'MATH10' });

    // 2. Users & Entities
    // Admin
    adminUser = await createTenantUser(school._id, {
      role: 'school_admin',
      loginId: 'admin@dashschool.com',
      email: 'admin@dashschool.com',
      passwordHash: await argon2.hash('Pass123'),
      mustChangePassword: false,
    });

    // Accountant
    accountantUser = await createTenantUser(school._id, {
      role: 'accountant',
      loginId: 'acc@dashschool.com',
      email: 'acc@dashschool.com',
      passwordHash: await argon2.hash('Pass123'),
      mustChangePassword: false,
    });

    // Teacher
    teacherUser = await createTenantUser(school._id, {
      role: 'teacher',
      loginId: '9876500001',
      mobile: '9876500001',
      passwordHash: await argon2.hash('Pass123'),
      mustChangePassword: false,
    });
    teacher = await Teacher.create({
      userId: teacherUser._id,
      name: 'Ramesh Sharma',
      mobile: '9876500001',
      employeeId: 'EMP001',
      dob: new Date('1985-06-12'),
      classes: [cls._id],
      sections: [sec._id],
    });

    // Student
    studentUser = await createTenantUser(school._id, {
      role: 'student',
      loginId: '9876500002',
      mobile: '9876500002',
      passwordHash: await argon2.hash('Pass123'),
      mustChangePassword: false,
    });
    student = await Student.create({
      userId: studentUser._id,
      name: 'Aarav Sharma',
      admissionNo: 'ADM001',
      rollNo: '10A01',
      classId: cls._id,
      sectionId: sec._id,
      mobile: '9876500002',
      dob: new Date('2010-05-15'),
    });

    // Parent
    parentUser = await createTenantUser(school._id, {
      role: 'parent',
      loginId: '9876500003',
      mobile: '9876500003',
      passwordHash: await argon2.hash('Pass123'),
      mustChangePassword: false,
    });
    parent = await Parent.create({
      userId: parentUser._id,
      name: 'Sunita Sharma',
      mobile: '9876500003',
    });

    await ParentStudentLink.create({
      parentId: parent._id,
      studentId: student._id,
      relationship: 'Mother',
    });
  });

  // Login helper
  const login = async (role, loginId, password = 'Pass123') => {
    if (role === 'school_admin') {
      const otpRes = await loginAdminViaOtp(request, school.slug, loginId);
      return otpRes.body.data.accessToken;
    }
    const res = await request
      .post('/api/v1/auth/login')
      .set('Host', `${school.slug}.${env.ROOT_DOMAIN}`)
      .send({ loginId, password, role });
    return res.body.data.accessToken;
  };

  const adminToken = await login('school_admin', 'admin@dashschool.com');
  const teacherToken = await login('teacher', '9876500001');
  const studentToken = await login('student', '9876500002');
  const parentToken = await login('parent', '9876500003');
  const accountantToken = await login('accountant', 'acc@dashschool.com');

  return {
    school,
    adminToken,
    teacherToken,
    studentToken,
    parentToken,
    accountantToken,
    cls,
    sec,
    subject,
    teacher,
    student,
  };
}

describe('Phase 7: Notice board, Homework, Exams & Marks, Timetable, Settings & Dashboard', () => {
  test('Notice board: Create, role-filtering, and deletion', async () => {
    const ctx = await setupPhase7TestEnv();
    const host = `${ctx.school.slug}.${env.ROOT_DOMAIN}`;

    // Admin creates notice for ALL
    const res1 = await request
      .post('/api/v1/notices')
      .set('Host', host)
      .set('Authorization', `Bearer ${ctx.adminToken}`)
      .send({
        title: 'Annual Sports Day',
        content: 'Sports day will be held on December 15th.',
        targetRoles: ['all'],
        priority: 'high',
      });
    expect(res1.status).toBe(201);
    expect(res1.body.data.title).toBe('Annual Sports Day');

    // Teacher creates notice for STUDENTS only
    const res2 = await request
      .post('/api/v1/notices')
      .set('Host', host)
      .set('Authorization', `Bearer ${ctx.teacherToken}`)
      .send({
        title: 'Math Quiz Tomorrow',
        content: 'Prepare chapters 1 to 3.',
        targetRoles: ['student'],
        priority: 'normal',
      });
    expect(res2.status).toBe(201);
    const studentNoticeId = res2.body.data._id;

    // Student lists notices -> sees both 'all' and 'student' notices
    const studentList = await request
      .get('/api/v1/notices')
      .set('Host', host)
      .set('Authorization', `Bearer ${ctx.studentToken}`);
    expect(studentList.status).toBe(200);
    expect(studentList.body.data.length).toBe(2);

    // Parent lists notices -> sees only 'all' notice (not the student-only one)
    const parentList = await request
      .get('/api/v1/notices')
      .set('Host', host)
      .set('Authorization', `Bearer ${ctx.parentToken}`);
    expect(parentList.status).toBe(200);
    expect(parentList.body.data.length).toBe(1);
    expect(parentList.body.data[0].title).toBe('Annual Sports Day');

    // Student cannot delete notice (403)
    const delFail = await request
      .delete(`/api/v1/notices/${studentNoticeId}`)
      .set('Host', host)
      .set('Authorization', `Bearer ${ctx.studentToken}`);
    expect(delFail.status).toBe(403);

    // Admin can delete notice
    const delSuccess = await request
      .delete(`/api/v1/notices/${studentNoticeId}`)
      .set('Host', host)
      .set('Authorization', `Bearer ${ctx.adminToken}`);
    expect(delSuccess.status).toBe(200);
  });

  test('Homework: Creation by teacher, viewing by student and RBAC', async () => {
    const ctx = await setupPhase7TestEnv();
    const host = `${ctx.school.slug}.${env.ROOT_DOMAIN}`;

    // Student cannot create homework
    const failRes = await request
      .post('/api/v1/homework')
      .set('Host', host)
      .set('Authorization', `Bearer ${ctx.studentToken}`)
      .send({
        classId: ctx.cls._id.toString(),
        sectionId: ctx.sec._id.toString(),
        subjectId: ctx.subject._id.toString(),
        title: 'Algebra Exercises',
        description: 'Complete problems 1 to 20',
        dueDate: '2026-12-01',
      });
    expect(failRes.status).toBe(403);

    // Teacher creates homework
    const createRes = await request
      .post('/api/v1/homework')
      .set('Host', host)
      .set('Authorization', `Bearer ${ctx.teacherToken}`)
      .send({
        classId: ctx.cls._id.toString(),
        sectionId: ctx.sec._id.toString(),
        subjectId: ctx.subject._id.toString(),
        title: 'Algebra Exercises',
        description: 'Complete problems 1 to 20',
        dueDate: '2026-12-01',
      });
    expect(createRes.status).toBe(201);
    expect(createRes.body.data.title).toBe('Algebra Exercises');

    // Student views homework (auto-filtered by student's class and section)
    const listRes = await request
      .get('/api/v1/homework')
      .set('Host', host)
      .set('Authorization', `Bearer ${ctx.studentToken}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.length).toBe(1);
    expect(listRes.body.data[0].title).toBe('Algebra Exercises');
  });

  test('Exams & Marks: Creation, grading, and report card calculation', async () => {
    const ctx = await setupPhase7TestEnv();
    const host = `${ctx.school.slug}.${env.ROOT_DOMAIN}`;

    // Admin creates exam
    const examRes = await request
      .post('/api/v1/exams')
      .set('Host', host)
      .set('Authorization', `Bearer ${ctx.adminToken}`)
      .send({
        name: 'Mid-Term Examination',
        classId: ctx.cls._id.toString(),
        startDate: new Date('2026-10-10').toISOString(),
        endDate: new Date('2026-10-20').toISOString(),
      });
    expect(examRes.status).toBe(201);
    const examId = examRes.body.data._id;

    // Teacher submits marks for student
    const marksRes = await request
      .post('/api/v1/exams/marks')
      .set('Host', host)
      .set('Authorization', `Bearer ${ctx.teacherToken}`)
      .send({
        examId,
        subjectId: ctx.subject._id.toString(),
        marks: [
          {
            studentId: ctx.student._id.toString(),
            marksObtained: 85,
            maxMarks: 100,
            remarks: 'Excellent performance',
          },
        ],
      });
    expect(marksRes.status).toBe(200);

    // Student checks report card
    const reportRes = await request
      .get(`/api/v1/exams/report-card/${ctx.student._id}/${examId}`)
      .set('Host', host)
      .set('Authorization', `Bearer ${ctx.studentToken}`);
    expect(reportRes.status).toBe(200);
    expect(reportRes.body.data.summary.percentage).toBe(85);
    expect(reportRes.body.data.summary.result).toBe('PASS');
    expect(reportRes.body.data.marks[0].grade).toBe('A');
  });

  test('Timetable: Entry creation and role schedule retrieval', async () => {
    const ctx = await setupPhase7TestEnv();
    const host = `${ctx.school.slug}.${env.ROOT_DOMAIN}`;

    // Admin creates timetable slot
    const ttRes = await request
      .post('/api/v1/timetable')
      .set('Host', host)
      .set('Authorization', `Bearer ${ctx.adminToken}`)
      .send({
        classId: ctx.cls._id.toString(),
        sectionId: ctx.sec._id.toString(),
        subjectId: ctx.subject._id.toString(),
        teacherId: ctx.teacher._id.toString(),
        dayOfWeek: 'monday',
        startTime: '09:00',
        endTime: '09:45',
        roomNo: 'Room 101',
      });
    expect(ttRes.status).toBe(201);

    // Teacher gets my-schedule
    const tSchedule = await request
      .get('/api/v1/timetable/my-schedule')
      .set('Host', host)
      .set('Authorization', `Bearer ${ctx.teacherToken}`);
    expect(tSchedule.status).toBe(200);
    expect(tSchedule.body.data.length).toBe(1);
    expect(tSchedule.body.data[0].startTime).toBe('09:00');

    // Student gets my-schedule
    const sSchedule = await request
      .get('/api/v1/timetable/my-schedule')
      .set('Host', host)
      .set('Authorization', `Bearer ${ctx.studentToken}`);
    expect(sSchedule.status).toBe(200);
    expect(sSchedule.body.data.length).toBe(1);
    expect(sSchedule.body.data[0].roomNo).toBe('Room 101');
  });

  test('School Settings: View, update, and audit', async () => {
    const ctx = await setupPhase7TestEnv();
    const host = `${ctx.school.slug}.${env.ROOT_DOMAIN}`;

    // View settings
    const viewRes = await request
      .get('/api/v1/settings/school')
      .set('Host', host)
      .set('Authorization', `Bearer ${ctx.adminToken}`);
    expect(viewRes.status).toBe(200);
    expect(viewRes.body.data.name).toBe(ctx.school.name);
    expect(viewRes.body.data.attendanceLockDays).toBe(7);

    // Update settings
    const updateRes = await request
      .put('/api/v1/settings/school')
      .set('Host', host)
      .set('Authorization', `Bearer ${ctx.adminToken}`)
      .send({
        attendanceLockDays: 5,
        phone: '9988776655',
      });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.attendanceLockDays).toBe(5);
    expect(updateRes.body.data.phone).toBe('9988776655');

    // Non-admin cannot update settings
    const failUpdate = await request
      .put('/api/v1/settings/school')
      .set('Host', host)
      .set('Authorization', `Bearer ${ctx.teacherToken}`)
      .send({ attendanceLockDays: 10 });
    expect(failUpdate.status).toBe(403);
  });

  test('Role-Specific Dashboards: school_admin, accountant, teacher, student, parent', async () => {
    const ctx = await setupPhase7TestEnv();
    const host = `${ctx.school.slug}.${env.ROOT_DOMAIN}`;

    // 1. School Admin Dashboard
    const adminDash = await request
      .get('/api/v1/dashboard')
      .set('Host', host)
      .set('Authorization', `Bearer ${ctx.adminToken}`);
    expect(adminDash.status).toBe(200);
    expect(adminDash.body.data.role).toBe('school_admin');
    expect(adminDash.body.data.metrics.totalStudents).toBe(1);
    expect(adminDash.body.data.metrics.totalTeachers).toBe(1);
    expect(adminDash.body.data.metrics.totalParents).toBe(1);
    expect(adminDash.body.data.subscription.status).toBe('active');

    // 2. Accountant Dashboard
    const accDash = await request
      .get('/api/v1/dashboard')
      .set('Host', host)
      .set('Authorization', `Bearer ${ctx.accountantToken}`);
    expect(accDash.status).toBe(200);
    expect(accDash.body.data.role).toBe('accountant');
    expect(accDash.body.data.metrics).toBeDefined();

    // 3. Teacher Dashboard
    const teacherDash = await request
      .get('/api/v1/dashboard')
      .set('Host', host)
      .set('Authorization', `Bearer ${ctx.teacherToken}`);
    expect(teacherDash.status).toBe(200);
    expect(teacherDash.body.data.role).toBe('teacher');
    expect(teacherDash.body.data.teacher.name).toBe('Ramesh Sharma');
    expect(teacherDash.body.data.assignedClasses.length).toBe(1);

    // 4. Student Dashboard
    const studentDash = await request
      .get('/api/v1/dashboard')
      .set('Host', host)
      .set('Authorization', `Bearer ${ctx.studentToken}`);
    expect(studentDash.status).toBe(200);
    expect(studentDash.body.data.role).toBe('student');
    expect(studentDash.body.data.student.name).toBe('Aarav Sharma');
    expect(studentDash.body.data.attendance).toBeDefined();

    // 5. Parent Dashboard
    const parentDash = await request
      .get('/api/v1/dashboard')
      .set('Host', host)
      .set('Authorization', `Bearer ${ctx.parentToken}`);
    expect(parentDash.status).toBe(200);
    expect(parentDash.body.data.role).toBe('parent');
    expect(parentDash.body.data.children.length).toBe(1);
    expect(parentDash.body.data.activeChild.student.name).toBe('Aarav Sharma');
  });
});
