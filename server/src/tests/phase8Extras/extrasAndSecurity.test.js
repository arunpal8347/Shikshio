import fs from 'fs';
import path from 'path';
import { describe, test, expect, beforeAll, afterAll, afterEach } from '@jest/globals';
import supertest from 'supertest';
import argon2 from 'argon2';
import { connectTestDB, closeTestDB, clearTestDB } from '../helpers/testDb.js';
import {
  createTestSchool,
  createTestSuperAdmin,
  createTenantUser,
  getTestEnv,
} from '../helpers/factories.js';
import { loginAdminViaOtp, loginSuperAdminViaOtp } from '../helpers/otpAuthHelper.js';
import { createApp } from '../../app.js';
import { createRouter } from '../../routes/v1/index.js';
import { UPLOADS_ROOT } from '../../services/mediaService.js';
import { runWithTenant } from '../../utils/asyncLocalStorage.js';
import Class from '../../models/Class.js';
import Section from '../../models/Section.js';
import Subject from '../../models/Subject.js';
import Student from '../../models/Student.js';
import Teacher from '../../models/Teacher.js';
import Exam from '../../models/Exam.js';
import Attendance from '../../models/Attendance.js';

let app;
let request;
const env = getTestEnv();

// Minimal valid 1x1 PNG buffer (magic bytes: 89 50 4E 47 0D 0A 1A 0A)
const VALID_PNG_BUF = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
  'hex'
);

beforeAll(async () => {
  await connectTestDB();
  const router = createRouter(env);
  app = createApp(env, router);
  request = supertest(app);
});

afterAll(async () => {
  await closeTestDB();
});

afterEach(async () => {
  await clearTestDB();
});

async function loginSchoolUser(slug, role, loginId, password) {
  if (role === 'school_admin') {
    const res = await loginAdminViaOtp(request, slug, loginId);
    return res.body.data.accessToken;
  }
  const res = await request
    .post('/api/v1/auth/login')
    .set('Host', `${slug}.localhost`)
    .send({ role, loginId, password });
  return res.body.data.accessToken;
}

describe('Phase 8 Extras, Media Limits & Isolation Audit', () => {
  test('Student photo upload enforces limit, deletes old file, blocks IDOR & fake image bytes, and admin can unlock', async () => {
    const school = await createTestSchool({ slug: 'photo-school' });
    await createTestSchool({ slug: 'other-photo' });

    const pwd = 'UserPass1';
    const hash = await argon2.hash(pwd);

    const adminUser = await createTenantUser(school._id, {
      role: 'school_admin',
      loginId: 'admin@photo.edu',
      passwordHash: hash,
    });
    const stuUserA = await createTenantUser(school._id, {
      role: 'student',
      loginId: '9800000001',
      passwordHash: hash,
    });
    const stuUserB = await createTenantUser(school._id, {
      role: 'student',
      loginId: '9800000002',
      passwordHash: hash,
    });

    let stuA;
    await runWithTenant({ schoolId: school._id }, async () => {
      const cls = await Class.create({ name: 'Class 8', order: 8 });
      const sec = await Section.create({ name: 'A', classId: cls._id });
      stuA = await Student.create({
        userId: stuUserA._id,
        admissionNo: 'PS-001',
        name: 'Photo Student A',
        dob: new Date('2012-01-01'),
        gender: 'male',
        classId: cls._id,
        sectionId: sec._id,
        mobile: '9800000001',
      });
      await Student.create({
        userId: stuUserB._id,
        admissionNo: 'PS-002',
        name: 'Photo Student B',
        dob: new Date('2012-01-02'),
        gender: 'female',
        classId: cls._id,
        sectionId: sec._id,
        mobile: '9800000002',
      });
    });

    const tokenAdmin = await loginSchoolUser('photo-school', 'school_admin', 'admin@photo.edu', pwd);
    const tokenA = await loginSchoolUser('photo-school', 'student', '9800000001', pwd);
    const tokenB = await loginSchoolUser('photo-school', 'student', '9800000002', pwd);

    // 1. Disguised text file rejected by magic-byte check & >1MB rejected
    const fakeRes = await request
      .post(`/api/v1/students/${stuA._id}/photo`)
      .set('Host', 'photo-school.localhost')
      .set('Authorization', `Bearer ${tokenA}`)
      .attach('photo', Buffer.from('not-actually-an-image'), { filename: 'evil.png', contentType: 'image/png' });
    expect(fakeRes.status).toBe(400);

    const tooBigRes = await request
      .post(`/api/v1/students/${stuA._id}/photo`)
      .set('Host', 'photo-school.localhost')
      .set('Authorization', `Bearer ${tokenA}`)
      .attach('photo', Buffer.alloc(1024 * 1024 + 100), { filename: 'big.png', contentType: 'image/png' });
    expect(tooBigRes.status).toBe(400);

    // 2. IDOR: Student B cannot upload photo for Student A
    const idorRes = await request
      .post(`/api/v1/students/${stuA._id}/photo`)
      .set('Host', 'photo-school.localhost')
      .set('Authorization', `Bearer ${tokenB}`)
      .attach('photo', VALID_PNG_BUF, { filename: 'a.png', contentType: 'image/png' });
    expect(idorRes.status).toBe(403);

    // 3. Upload #1 by Student A succeeds & file exists on disk
    const up1 = await request
      .post(`/api/v1/students/${stuA._id}/photo`)
      .set('Host', 'photo-school.localhost')
      .set('Authorization', `Bearer ${tokenA}`)
      .attach('photo', VALID_PNG_BUF, { filename: 'p1.png', contentType: 'image/png' });
    expect(up1.status).toBe(200);
    expect(up1.body.data.photoUpdateCount).toBe(1);
    const url1 = up1.body.data.photoUrl;
    const diskPath1 = path.join(UPLOADS_ROOT, school._id.toString(), path.basename(url1));
    expect(fs.existsSync(diskPath1)).toBe(true);

    // Cross-tenant media fetch blocked
    const crossMedia = await request.get(url1).set('Host', 'other-photo.localhost');
    expect(crossMedia.status).toBe(403);

    // Same-tenant media fetch succeeds
    const sameMedia = await request.get(url1).set('Host', 'photo-school.localhost');
    expect(sameMedia.status).toBe(200);

    // 4. Upload #2 by Student A deletes old file (diskPath1) and succeeds
    const up2 = await request
      .post(`/api/v1/students/${stuA._id}/photo`)
      .set('Host', 'photo-school.localhost')
      .set('Authorization', `Bearer ${tokenA}`)
      .attach('photo', VALID_PNG_BUF, { filename: 'p2.png', contentType: 'image/png' });
    expect(up2.status).toBe(200);
    expect(up2.body.data.photoUpdateCount).toBe(2);
    expect(fs.existsSync(diskPath1)).toBe(false);

    // 5. Upload #3 by Student A is BLOCKED (limit 2)
    const up3 = await request
      .post(`/api/v1/students/${stuA._id}/photo`)
      .set('Host', 'photo-school.localhost')
      .set('Authorization', `Bearer ${tokenA}`)
      .attach('photo', VALID_PNG_BUF, { filename: 'p3.png', contentType: 'image/png' });
    expect(up3.status).toBe(403);

    // 6. Admin unlocks Student A photo limit -> Student A can upload again
    const unlockRes = await request
      .post(`/api/v1/students/${stuA._id}/unlock-photo`)
      .set('Host', 'photo-school.localhost')
      .set('Authorization', `Bearer ${tokenAdmin}`);
    expect(unlockRes.status).toBe(200);

    const up4 = await request
      .post(`/api/v1/students/${stuA._id}/photo`)
      .set('Host', 'photo-school.localhost')
      .set('Authorization', `Bearer ${tokenA}`)
      .attach('photo', VALID_PNG_BUF, { filename: 'p4.png', contentType: 'image/png' });
    expect(up4.status).toBe(200);
    expect(up4.body.data.photoUpdateCount).toBe(1);

    // Cleanup disk artifact
    fs.rmSync(path.join(UPLOADS_ROOT, school._id.toString()), { recursive: true, force: true });
    expect(adminUser).toBeDefined();
  });

  test('School logo upload locks after 1 upload and only Super Admin can unlock', async () => {
    const school = await createTestSchool({ slug: 'logo-school' });
    const pwd = 'UserPass1';
    const hash = await argon2.hash(pwd);

    await createTenantUser(school._id, {
      role: 'school_admin',
      loginId: 'admin@logo.edu',
      passwordHash: hash,
    });
    await createTestSuperAdmin({ email: 'sa-logo@test.com', passwordHash: hash });

    const tokenAdmin = await loginSchoolUser('logo-school', 'school_admin', 'admin@logo.edu', pwd);
    const saLogin = await loginSuperAdminViaOtp(request, 'sa-logo@test.com');
    const tokenSA = saLogin.body.data.accessToken;

    // 1. First logo upload succeeds & locks
    const up1 = await request
      .post('/api/v1/settings/school/logo')
      .set('Host', 'logo-school.localhost')
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .attach('logo', VALID_PNG_BUF, { filename: 'logo1.png', contentType: 'image/png' });
    expect(up1.status).toBe(200);
    expect(up1.body.data.logoLocked).toBe(true);

    // School-status returns school-specific logo
    const statusRes = await request.get('/api/v1/auth/school-status').set('Host', 'logo-school.localhost');
    expect(statusRes.status).toBe(200);
    expect(statusRes.body.data.school.logo).toBe(up1.body.data.logo);

    // 2. Second logo upload by School Admin is blocked (403)
    const up2 = await request
      .post('/api/v1/settings/school/logo')
      .set('Host', 'logo-school.localhost')
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .attach('logo', VALID_PNG_BUF, { filename: 'logo2.png', contentType: 'image/png' });
    expect(up2.status).toBe(403);

    // 3. Super Admin unlocks logo -> School Admin can replace it
    const unlock = await request
      .post(`/api/v1/super-admin/schools/${school._id}/unlock-logo`)
      .set('Host', 'admin.localhost')
      .set('Authorization', `Bearer ${tokenSA}`);
    expect(unlock.status).toBe(200);
    expect(unlock.body.data.logoLocked).toBe(false);

    const up3 = await request
      .post('/api/v1/settings/school/logo')
      .set('Host', 'logo-school.localhost')
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .attach('logo', VALID_PNG_BUF, { filename: 'logo3.png', contentType: 'image/png' });
    expect(up3.status).toBe(200);
    expect(up3.body.data.logoLocked).toBe(true);

    fs.rmSync(path.join(UPLOADS_ROOT, school._id.toString()), { recursive: true, force: true });
  });

  test('Class Teacher assignment, Exam Marks edit & results IDOR, Monthly Attendance, Salary, Library, and MCQ Homework', async () => {
    const school = await createTestSchool({ slug: 'erp-full' });
    const pwd = 'UserPass1';
    const hash = await argon2.hash(pwd);

    const admUser = await createTenantUser(school._id, { role: 'school_admin', loginId: 'admin@full.edu', passwordHash: hash });
    const tchUser = await createTenantUser(school._id, { role: 'teacher', loginId: '9811111111', passwordHash: hash });
    const stuUser1 = await createTenantUser(school._id, { role: 'student', loginId: '9822222221', passwordHash: hash });
    const stuUser2 = await createTenantUser(school._id, { role: 'student', loginId: '9822222222', passwordHash: hash });

    let cls10, cls9, secA, sec9A, subMath, teacher, stu1, stu2, exam;
    await runWithTenant({ schoolId: school._id }, async () => {
      cls10 = await Class.create({ name: 'Grade 10', order: 10 });
      cls9 = await Class.create({ name: 'Grade 9', order: 9 });
      secA = await Section.create({ name: 'A', classId: cls10._id });
      sec9A = await Section.create({ name: 'A', classId: cls9._id });
      subMath = await Subject.create({ name: 'Mathematics', code: 'MATH10' });
      teacher = await Teacher.create({ userId: tchUser._id, name: 'Ramesh Sir', employeeId: 'EMP01', dob: new Date('1985-06-15'), mobile: '9811111111' });
      stu1 = await Student.create({
        userId: stuUser1._id,
        admissionNo: 'EF-001',
        name: 'Alice',
        dob: new Date('2010-05-05'),
        gender: 'female',
        classId: cls10._id,
        sectionId: secA._id,
        mobile: '9822222221',
      });
      stu2 = await Student.create({
        userId: stuUser2._id,
        admissionNo: 'EF-002',
        name: 'Bob',
        dob: new Date('2011-05-05'),
        gender: 'male',
        classId: cls9._id,
        sectionId: sec9A._id,
        mobile: '9822222222',
      });
      exam = await Exam.create({
        name: 'Unit Test 1',
        classId: cls10._id,
        startDate: new Date('2026-04-01'),
        endDate: new Date('2026-04-05'),
      });
      await Attendance.create([
        { studentId: stu1._id, classId: cls10._id, sectionId: secA._id, date: new Date('2026-03-10T00:00:00.000Z'), status: 'present', markedBy: admUser._id },
        { studentId: stu1._id, classId: cls10._id, sectionId: secA._id, date: new Date('2026-04-12T00:00:00.000Z'), status: 'absent', markedBy: admUser._id },
      ]);
    });

    const tokAdmin = await loginSchoolUser('erp-full', 'school_admin', 'admin@full.edu', pwd);
    const tokTch = await loginSchoolUser('erp-full', 'teacher', '9811111111', pwd);
    const tokStu1 = await loginSchoolUser('erp-full', 'student', '9822222221', pwd);
    const tokStu2 = await loginSchoolUser('erp-full', 'student', '9822222222', pwd);

    // 1. Class Teacher Assignment
    const assignCls = await request
      .put(`/api/v1/academics/classes/${cls10._id}/teacher`)
      .set('Host', 'erp-full.localhost')
      .set('Authorization', `Bearer ${tokAdmin}`)
      .send({ classTeacherId: teacher._id });
    expect(assignCls.status).toBe(200);
    expect(assignCls.body.data.classTeacherId.name).toBe('Ramesh Sir');

    const assignSec = await request
      .put(`/api/v1/academics/sections/${secA._id}/teacher`)
      .set('Host', 'erp-full.localhost')
      .set('Authorization', `Bearer ${tokAdmin}`)
      .send({ classTeacherId: teacher._id });
    expect(assignSec.status).toBe(200);

    // 2. Exam Marks Upload & Edit + Results IDOR
    const mSave1 = await request
      .post('/api/v1/exams/marks')
      .set('Host', 'erp-full.localhost')
      .set('Authorization', `Bearer ${tokTch}`)
      .send({
        examId: exam._id,
        subjectId: subMath._id,
        marks: [{ studentId: stu1._id, marksObtained: 72, maxMarks: 100, remarks: 'Good' }],
      });
    expect(mSave1.status).toBe(200);

    const mSave2 = await request
      .post('/api/v1/exams/marks')
      .set('Host', 'erp-full.localhost')
      .set('Authorization', `Bearer ${tokAdmin}`)
      .send({
        examId: exam._id,
        subjectId: subMath._id,
        marks: [{ studentId: stu1._id, marksObtained: 92, maxMarks: 100, remarks: 'Updated' }],
      });
    expect(mSave2.status).toBe(200);

    const examMarks = await request
      .get(`/api/v1/exams/${exam._id}/marks?subjectId=${subMath._id}`)
      .set('Host', 'erp-full.localhost')
      .set('Authorization', `Bearer ${tokTch}`);
    expect(examMarks.status).toBe(200);
    expect(examMarks.body.data[0].marksObtained).toBe(92);

    const stu1Results = await request
      .get(`/api/v1/exams/student/${stu1._id}/results`)
      .set('Host', 'erp-full.localhost')
      .set('Authorization', `Bearer ${tokStu1}`);
    expect(stu1Results.status).toBe(200);
    expect(stu1Results.body.data.results[0].percentage).toBe(92);

    const idorResults = await request
      .get(`/api/v1/exams/student/${stu1._id}/results`)
      .set('Host', 'erp-full.localhost')
      .set('Authorization', `Bearer ${tokStu2}`);
    expect(idorResults.status).toBe(403);

    // 3. Monthly Attendance filter
    const marAtt = await request
      .get(`/api/v1/attendance/student/${stu1._id}?month=2026-03`)
      .set('Host', 'erp-full.localhost')
      .set('Authorization', `Bearer ${tokStu1}`);
    expect(marAtt.status).toBe(200);
    expect(marAtt.body.data.records).toHaveLength(1);
    expect(marAtt.body.data.records[0].status).toBe('present');

    // 4. Teacher Salary
    const markSal = await request
      .post('/api/v1/salary/mark')
      .set('Host', 'erp-full.localhost')
      .set('Authorization', `Bearer ${tokAdmin}`)
      .send({
        teacherId: teacher._id,
        month: 4,
        year: 2026,
        baseAmount: 40000,
        bonus: 2000,
        deductions: 500,
        status: 'paid',
        mode: 'bank_transfer',
        reference: 'UTR-12345',
      });
    expect(markSal.status).toBe(200);
    expect(markSal.body.data.netAmount).toBe(41500);

    const mySlips = await request
      .get('/api/v1/salary/my-slips')
      .set('Host', 'erp-full.localhost')
      .set('Authorization', `Bearer ${tokTch}`);
    expect(mySlips.status).toBe(200);
    expect(mySlips.body.data[0].netAmount).toBe(41500);

    const stuSalBlock = await request
      .get('/api/v1/salary/my-slips')
      .set('Host', 'erp-full.localhost')
      .set('Authorization', `Bearer ${tokStu1}`);
    expect(stuSalBlock.status).toBe(403);

    // 5. Library catalog, issue, student isolation & return
    const addBook = await request
      .post('/api/v1/library/books')
      .set('Host', 'erp-full.localhost')
      .set('Authorization', `Bearer ${tokAdmin}`)
      .send({ title: 'NCERT Physics 10', author: 'NCERT', totalCopies: 2, shelfCode: 'S-1' });
    expect(addBook.status).toBe(201);
    const bookId = addBook.body.data._id;

    const issueBook = await request
      .post('/api/v1/library/issue')
      .set('Host', 'erp-full.localhost')
      .set('Authorization', `Bearer ${tokTch}`)
      .send({ bookId, studentId: stu1._id, dueDate: '2026-05-01T00:00:00.000Z' });
    expect(issueBook.status).toBe(201);
    const issueId = issueBook.body.data._id;

    const stu1Issues = await request
      .get('/api/v1/library/issues')
      .set('Host', 'erp-full.localhost')
      .set('Authorization', `Bearer ${tokStu1}`);
    expect(stu1Issues.body.data).toHaveLength(1);

    const stu2Issues = await request
      .get('/api/v1/library/issues')
      .set('Host', 'erp-full.localhost')
      .set('Authorization', `Bearer ${tokStu2}`);
    expect(stu2Issues.body.data).toHaveLength(0);

    const retBook = await request
      .post(`/api/v1/library/return/${issueId}`)
      .set('Host', 'erp-full.localhost')
      .set('Authorization', `Bearer ${tokTch}`)
      .send({ fineAmount: 0 });
    expect(retBook.status).toBe(200);
    expect(retBook.body.data.status).toBe('returned');

    // 6. MCQ Homework: hidden answer key before submit, auto-grade on submit, class isolation
    const createMcq = await request
      .post('/api/v1/homework')
      .set('Host', 'erp-full.localhost')
      .set('Authorization', `Bearer ${tokTch}`)
      .send({
        classId: cls10._id,
        sectionId: secA._id,
        subjectId: subMath._id,
        type: 'mcq',
        title: 'Algebra Quiz',
        description: 'Pick the correct value of x.',
        questions: [
          { questionText: '2x = 10, x = ?', options: ['3', '5', '10', '20'], correctIndex: 1, marks: 5 },
          { questionText: 'x + 4 = 9, x = ?', options: ['5', '6', '7', '13'], correctIndex: 0, marks: 5 },
        ],
        dueDate: new Date(Date.now() + 86400000).toISOString(),
      });
    expect(createMcq.status).toBe(201);
    const hwId = createMcq.body.data._id;

    const listBefore = await request
      .get('/api/v1/homework')
      .set('Host', 'erp-full.localhost')
      .set('Authorization', `Bearer ${tokStu1}`);
    expect(listBefore.status).toBe(200);
    expect(listBefore.body.data[0].questions[0].correctIndex).toBeUndefined();

    const wrongClassSub = await request
      .post(`/api/v1/homework/${hwId}/submit`)
      .set('Host', 'erp-full.localhost')
      .set('Authorization', `Bearer ${tokStu2}`)
      .send({ answers: [1, 0] });
    expect(wrongClassSub.status).toBe(403);

    const submitOk = await request
      .post(`/api/v1/homework/${hwId}/submit`)
      .set('Host', 'erp-full.localhost')
      .set('Authorization', `Bearer ${tokStu1}`)
      .send({ answers: [1, 2] });
    expect(submitOk.status).toBe(200);
    expect(submitOk.body.data.score).toBe(5);
    expect(submitOk.body.data.totalMarks).toBe(10);

    const subs = await request
      .get(`/api/v1/homework/${hwId}/submissions`)
      .set('Host', 'erp-full.localhost')
      .set('Authorization', `Bearer ${tokTch}`);
    expect(subs.status).toBe(200);
    expect(subs.body.data).toHaveLength(1);
    expect(subs.body.data[0].score).toBe(5);
  });
});
