import { describe, test, expect, beforeAll, afterAll, afterEach } from '@jest/globals';
import supertest from 'supertest';
import { connectTestDB, closeTestDB, clearTestDB } from '../helpers/testDb.js';
import { createTestSchool, createTenantUser, getTestEnv } from '../helpers/factories.js';
import { loginAdminViaOtp } from '../helpers/otpAuthHelper.js';
import { createApp } from '../../app.js';
import { runWithTenant } from '../../utils/asyncLocalStorage.js';
import ExcelJS from 'exceljs';
import argon2 from 'argon2';
import School from '../../models/School.js';
import User from '../../models/User.js';
import Student from '../../models/Student.js';
import Teacher from '../../models/Teacher.js';
import Parent from '../../models/Parent.js';
import ParentStudentLink from '../../models/ParentStudentLink.js';
import Class from '../../models/Class.js';
import Section from '../../models/Section.js';
import { sanitizeFormula } from '../../utils/csvSanitizer.js';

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

async function setupSchoolAndAdmin() {
  const school = await createTestSchool({ slug: 'core-school', status: 'active' });
  let adminUser;
  await runWithTenant({ schoolId: school._id }, async () => {
    adminUser = await createTenantUser(school._id, {
      role: 'school_admin',
      loginId: 'admin@coreschool.com',
      email: 'admin@coreschool.com',
      name: 'Headmaster',
      passwordHash: await argon2.hash('AdminPass123'),
      mustChangePassword: false,
    });
  });

  const loginRes = await loginAdminViaOtp(request, 'core-school', 'admin@coreschool.com');

  return {
    school,
    adminToken: loginRes.body.data.accessToken,
    adminUser,
  };
}

describe('Phase 4: Academic Setup', () => {
  test('create academic year, class, and section', async () => {
    const { school, adminToken } = await setupSchoolAndAdmin();

    // Create academic year
    const yearRes = await request
      .post('/api/v1/academics/years')
      .set('Host', 'core-school.localhost')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: '2024-2025',
        startDate: '2024-04-01T00:00:00.000Z',
        endDate: '2025-03-31T00:00:00.000Z',
        isCurrent: true,
      });

    expect(yearRes.status).toBe(201);
    expect(yearRes.body.data.name).toBe('2024-2025');

    // Create class
    const classRes = await request
      .post('/api/v1/academics/classes')
      .set('Host', 'core-school.localhost')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Class 10',
        order: 10,
        academicYearId: yearRes.body.data._id,
      });

    expect(classRes.status).toBe(201);
    const classId = classRes.body.data._id;

    // Create section
    const sectionRes = await request
      .post('/api/v1/academics/sections')
      .set('Host', 'core-school.localhost')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'A',
        classId,
        roomNo: '101',
      });

    expect(sectionRes.status).toBe(201);
    expect(sectionRes.body.data.name).toBe('A');
  });
});

describe('Phase 4: Students, Default Passwords & Sibling Linking', () => {
  test('create student with auto user creation, default password, and auto parent', async () => {
    const { school, adminToken } = await setupSchoolAndAdmin();

    // Create class & section
    let classId, sectionId;
    await runWithTenant({ schoolId: school._id }, async () => {
      const c = await Class.create({ name: 'Class 9', order: 9 });
      classId = c._id.toString();
      const s = await Section.create({ name: 'A', classId: c._id });
      sectionId = s._id.toString();
    });

    const res = await request
      .post('/api/v1/students')
      .set('Host', 'core-school.localhost')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        admissionNo: 'ADM001',
        name: 'Arun Kumar',
        dob: '2008-09-17',
        gender: 'male',
        classId,
        sectionId,
        rollNo: '12',
        mobile: '9876543210',
        parentName: 'Suresh Kumar',
        parentMobile: '9876543210',
        parentRelation: 'Father',
      });

    expect(res.status).toBe(201);
    expect(res.body.data.student.name).toBe('Arun Kumar');
    expect(res.body.data.credentials.loginId).toBe('9876543210');

    // Test that the student can log in using default password (ARUN17092008)
    const studentLogin = await request
      .post('/api/v1/auth/login')
      .set('Host', 'core-school.localhost')
      .send({
        loginId: '9876543210',
        password: 'ARUN17092008',
        role: 'student',
      });

    expect(studentLogin.status).toBe(200);
    expect(studentLogin.body.data.user.mustChangePassword).toBe(true);

    // Test that parent was auto-created and can log in with default password (SURESHARUN)
    const parentLogin = await request
      .post('/api/v1/auth/login')
      .set('Host', 'core-school.localhost')
      .send({
        loginId: '9876543210',
        password: 'SURESHARUN',
        role: 'parent',
      });

    expect(parentLogin.status).toBe(200);
    expect(parentLogin.body.data.user.role).toBe('parent');
  });

  test('sibling handling: duplicate mobile assigns suffix to student loginId and links to same parent', async () => {
    const { school, adminToken } = await setupSchoolAndAdmin();

    let classId, sectionId;
    await runWithTenant({ schoolId: school._id }, async () => {
      const c = await Class.create({ name: 'Class 8', order: 8 });
      classId = c._id.toString();
      const s = await Section.create({ name: 'B', classId: c._id });
      sectionId = s._id.toString();
    });

    // Student 1 (elder brother)
    const res1 = await request
      .post('/api/v1/students')
      .set('Host', 'core-school.localhost')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        admissionNo: 'ADM002',
        name: 'Rahul Sharma',
        dob: '2008-01-10',
        classId,
        sectionId,
        mobile: '9123456789',
        parentName: 'Ramesh Sharma',
        parentMobile: '9123456789',
      });

    expect(res1.status).toBe(201);
    expect(res1.body.data.credentials.loginId).toBe('9123456789');

    // Student 2 (younger brother with same shared mobile)
    const res2 = await request
      .post('/api/v1/students')
      .set('Host', 'core-school.localhost')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        admissionNo: 'ADM003',
        name: 'Rohan Sharma',
        dob: '2010-05-20',
        classId,
        sectionId,
        mobile: '9123456789',
        parentName: 'Ramesh Sharma',
        parentMobile: '9123456789',
      });

    expect(res2.status).toBe(201);
    // Auto-assigned unique loginId by appending suffix -2
    expect(res2.body.data.credentials.loginId).toBe('9123456789-2');

    // Younger brother logs in with his suffix loginId and his own default password (ROHAN20052010)
    const login2 = await request
      .post('/api/v1/auth/login')
      .set('Host', 'core-school.localhost')
      .send({
        loginId: '9123456789-2',
        password: 'ROHAN20052010',
        role: 'student',
      });

    expect(login2.status).toBe(200);

    // Verify parent has both children linked
    const parents = await runWithTenant({ schoolId: school._id }, async () => {
      return Parent.find({ mobile: '9123456789' });
    });
    expect(parents.length).toBe(1); // Only one parent document created!

    // Parent logs in and views both linked children
    const parentLogin = await request
      .post('/api/v1/auth/login')
      .set('Host', 'core-school.localhost')
      .send({
        loginId: '9123456789',
        password: 'RAMESHRAHUL', // parent default uses first child
        role: 'parent',
      });

    expect(parentLogin.status).toBe(200);
    const parentRestrictedToken = parentLogin.body.data.accessToken;

    // Parent changes password to get full access
    const changeRes = await request
      .post('/api/v1/auth/change-password')
      .set('Host', 'core-school.localhost')
      .set('Authorization', `Bearer ${parentRestrictedToken}`)
      .send({ oldPassword: 'RAMESHRAHUL', newPassword: 'NewParentPass123' });

    expect(changeRes.status).toBe(200);

    // Login with new password for full token
    const newParentLogin = await request
      .post('/api/v1/auth/login')
      .set('Host', 'core-school.localhost')
      .send({
        loginId: '9123456789',
        password: 'NewParentPass123',
        role: 'parent',
      });

    expect(newParentLogin.status).toBe(200);
    const parentToken = newParentLogin.body.data.accessToken;

    const myChildren = await request
      .get('/api/v1/parents/my-children')
      .set('Host', 'core-school.localhost')
      .set('Authorization', `Bearer ${parentToken}`);

    expect(myChildren.status).toBe(200);
    expect(myChildren.body.data.length).toBe(2);
  });
});

describe('Phase 4: Mark-Out, Reactivate & Password Reset Button', () => {
  test('mark out student invalidates session; reactivate restores access', async () => {
    const { school, adminToken } = await setupSchoolAndAdmin();

    let studentId, studentUserId;
    await runWithTenant({ schoolId: school._id }, async () => {
      const c = await Class.create({ name: 'Class 7' });
      const s = await Section.create({ name: 'A', classId: c._id });

      const u = await User.create({
        role: 'student',
        loginId: '9998887771',
        name: 'Vikas Singh',
        passwordHash: await argon2.hash('VIKAS01012009'),
        mustChangePassword: false,
      });
      studentUserId = u._id;

      const st = await Student.create({
        userId: u._id,
        admissionNo: 'ADM004',
        name: 'Vikas Singh',
        dob: new Date('2009-01-01'),
        classId: c._id,
        sectionId: s._id,
        mobile: '9998887771',
      });
      studentId = st._id.toString();
    });

    // Mark out student
    const markOutRes = await request
      .post(`/api/v1/students/${studentId}/mark-out`)
      .set('Host', 'core-school.localhost')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'transferred', remarks: 'Moving to Delhi' });

    expect(markOutRes.status).toBe(200);
    expect(markOutRes.body.data.status).toBe('inactive');

    // Login must now fail for student
    const loginAttempt = await request
      .post('/api/v1/auth/login')
      .set('Host', 'core-school.localhost')
      .send({ loginId: '9998887771', password: 'VIKAS01012009', role: 'student' });

    expect(loginAttempt.status).toBe(401);

    // Reactivate student
    const reactivateRes = await request
      .post(`/api/v1/students/${studentId}/reactivate`)
      .set('Host', 'core-school.localhost')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(reactivateRes.status).toBe(200);

    // Login succeeds again
    const loginAgain = await request
      .post('/api/v1/auth/login')
      .set('Host', 'core-school.localhost')
      .send({ loginId: '9998887771', password: 'VIKAS01012009', role: 'student' });

    expect(loginAgain.status).toBe(200);
  });

  test('admin password reset button restores user default password and forces change', async () => {
    const { school, adminToken } = await setupSchoolAndAdmin();

    let studentId, studentUserId;
    await runWithTenant({ schoolId: school._id }, async () => {
      const c = await Class.create({ name: 'Class 6' });
      const s = await Section.create({ name: 'A', classId: c._id });

      const u = await User.create({
        role: 'student',
        loginId: '9998887772',
        name: 'Amit Patel',
        passwordHash: await argon2.hash('CustomPassword999'), // user had set a custom password
        mustChangePassword: false,
      });
      studentUserId = u._id.toString();

      const st = await Student.create({
        userId: u._id,
        admissionNo: 'ADM005',
        name: 'Amit Patel',
        dob: new Date('2011-03-15'),
        classId: c._id,
        sectionId: s._id,
        mobile: '9998887772',
      });
      studentId = st._id.toString();
    });

    // Admin clicks "Reset Password" button for Amit
    const resetRes = await request
      .post(`/api/v1/users/${studentUserId}/reset-password`)
      .set('Host', 'core-school.localhost')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(resetRes.status).toBe(200);
    expect(resetRes.body.data.mustChangePassword).toBe(true);

    // Custom password stops working
    const oldLogin = await request
      .post('/api/v1/auth/login')
      .set('Host', 'core-school.localhost')
      .send({ loginId: '9998887772', password: 'CustomPassword999', role: 'student' });

    expect(oldLogin.status).toBe(401);

    // Deterministic default password works (AMIT15032011)
    const defaultLogin = await request
      .post('/api/v1/auth/login')
      .set('Host', 'core-school.localhost')
      .send({ loginId: '9998887772', password: 'AMIT15032011', role: 'student' });

    expect(defaultLogin.status).toBe(200);
    expect(defaultLogin.body.data.user.mustChangePassword).toBe(true);
  });
});

describe('Phase 4: Teachers', () => {
  test('create teacher with auto user and mark out', async () => {
    const { school, adminToken } = await setupSchoolAndAdmin();

    const res = await request
      .post('/api/v1/teachers')
      .set('Host', 'core-school.localhost')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Sunita Rao',
        dob: '1982-11-25',
        gender: 'female',
        mobile: '9811223344',
        email: 'sunita@school.com',
        qualification: 'M.Sc., M.Ed.',
      });

    expect(res.status).toBe(201);
    expect(res.body.data.teacher.name).toBe('Sunita Rao');
    expect(res.body.data.credentials.loginId).toBe('9811223344');

    // Teacher logs in with default password: SUNITA25111982
    const login = await request
      .post('/api/v1/auth/login')
      .set('Host', 'core-school.localhost')
      .send({
        loginId: '9811223344',
        password: 'SUNITA25111982',
        role: 'teacher',
      });

    expect(login.status).toBe(200);
    expect(login.body.data.user.role).toBe('teacher');

    // Mark out teacher
    const markOut = await request
      .post(`/api/v1/teachers/${res.body.data.teacher._id}/mark-out`)
      .set('Host', 'core-school.localhost')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'Relocated' });

    expect(markOut.status).toBe(200);

    // Login fails after mark out
    const failedLogin = await request
      .post('/api/v1/auth/login')
      .set('Host', 'core-school.localhost')
      .send({
        loginId: '9811223344',
        password: 'SUNITA25111982',
        role: 'teacher',
      });

    expect(failedLogin.status).toBe(401);
  });
});

describe('Phase 4: Bulk Upload & CSV Formula Sanitization', () => {
  test('formula sanitizer prefixes risky formula characters', () => {
    expect(sanitizeFormula('=1+2')).toBe("'=1+2");
    expect(sanitizeFormula('+cmd|')).toBe("'+cmd|");
    expect(sanitizeFormula('-100')).toBe("'-100");
    expect(sanitizeFormula('@SUM(A1:A10)')).toBe("'@SUM(A1:A10)");
    expect(sanitizeFormula('Normal Name')).toBe('Normal Name');
  });

  test('bulk upload template download', async () => {
    const { school, adminToken } = await setupSchoolAndAdmin();

    const res = await request
      .get('/api/v1/bulk-upload/template/students')
      .set('Host', 'core-school.localhost')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.header['content-type']).toContain('spreadsheetml');
  });

  test('bulk upload students with Excel file', async () => {
    const { school, adminToken } = await setupSchoolAndAdmin();

    // Setup class and section
    await runWithTenant({ schoolId: school._id }, async () => {
      const c = await Class.create({ name: 'Class 5', order: 5 });
      await Section.create({ name: 'A', classId: c._id });
    });

    // Create Excel buffer
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Students');

    sheet.columns = [
      { header: 'Admission No*', key: 'admissionNo' },
      { header: 'Full Name*', key: 'name' },
      { header: 'Date of Birth* (DD-MM-YYYY)', key: 'dob' },
      { header: 'Gender', key: 'gender' },
      { header: 'Class Name*', key: 'className' },
      { header: 'Section Name*', key: 'sectionName' },
      { header: 'Roll No', key: 'rollNo' },
      { header: 'Mobile Number*', key: 'mobile' },
      { header: 'Address', key: 'address' },
      { header: 'Parent Name*', key: 'parentName' },
      { header: 'Parent Mobile*', key: 'parentMobile' },
      { header: 'Parent Relation', key: 'parentRelation' },
    ];

    sheet.addRow({
      admissionNo: 'BULK001',
      name: 'Karan Mehra',
      dob: '12-08-2012',
      gender: 'male',
      className: 'Class 5',
      sectionName: 'A',
      rollNo: '1',
      mobile: '9800000001',
      address: 'Street 1',
      parentName: 'Sunil Mehra',
      parentMobile: '9800000001',
      parentRelation: 'Father',
    });

    // Second row: invalid class to test error reporting
    sheet.addRow({
      admissionNo: 'BULK002',
      name: 'Bad Class Student',
      dob: '10-10-2012',
      gender: 'female',
      className: 'NonExistentClass',
      sectionName: 'A',
      rollNo: '2',
      mobile: '9800000002',
      parentName: 'Parent',
      parentMobile: '9800000002',
      parentRelation: 'Mother',
    });

    const buffer = await workbook.xlsx.writeBuffer();

    const uploadRes = await request
      .post('/api/v1/bulk-upload/students')
      .set('Host', 'core-school.localhost')
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('file', Buffer.from(buffer), 'students.xlsx');

    expect(uploadRes.status).toBe(200);
    expect(uploadRes.body.data.successCount).toBe(1);
    expect(uploadRes.body.data.errorCount).toBe(1);
    expect(uploadRes.body.data.errors[0].message).toContain('not found in school setup');

    // Confirm student was created in DB
    const student = await runWithTenant({ schoolId: school._id }, async () => {
      return Student.findOne({ admissionNo: 'BULK001' });
    });
    expect(student).toBeDefined();
    expect(student.name).toBe('Karan Mehra');
  });

  test('auto admission no, edit student, promote class, and auto employee id / edit teacher', async () => {
    const { school, adminToken } = await setupSchoolAndAdmin();

    let cls1, sec1, cls2, sec2;
    await runWithTenant({ schoolId: school._id }, async () => {
      cls1 = await Class.create({ name: 'Class 8', order: 8 });
      sec1 = await Section.create({ name: 'A', classId: cls1._id });
      cls2 = await Class.create({ name: 'Class 9', order: 9 });
      sec2 = await Section.create({ name: 'A', classId: cls2._id });
    });

    // 1. Auto Admission No check & Student Create with full profile
    const nextRes = await request
      .get('/api/v1/students/next-admission-no')
      .set('Host', 'core-school.localhost')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(nextRes.status).toBe(200);
    expect(nextRes.body.data.nextAdmissionNo).toMatch(/001$/);

    const createRes = await request
      .post('/api/v1/students')
      .set('Host', 'core-school.localhost')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Meera Joshi',
        dob: '2011-03-10',
        gender: 'female',
        classId: cls1._id.toString(),
        sectionId: sec1._id.toString(),
        mobile: '9111222333',
        address: '45 Rose Garden, Pune',
        bloodGroup: 'B+',
        previousSchool: 'City Public School',
        parentName: 'Rakesh Joshi',
        parentMobile: '9111222444',
        parentEmail: 'rakesh@test.com',
      });
    expect(createRes.status).toBe(201);
    const stdId = createRes.body.data.student._id;
    expect(createRes.body.data.student.admissionNo).toMatch(/001$/);
    expect(createRes.body.data.student.address).toBe('45 Rose Garden, Pune');

    // 2. Next admission no increments automatically to 002
    const nextRes2 = await request
      .get('/api/v1/students/next-admission-no')
      .set('Host', 'core-school.localhost')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(nextRes2.body.data.nextAdmissionNo).toMatch(/002$/);

    // 3. Edit student profile
    const editStd = await request
      .put(`/api/v1/students/${stdId}`)
      .set('Host', 'core-school.localhost')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ address: '99 New Park, Pune', rollNo: '12', parentEmail: 'rakesh.new@test.com' });
    expect(editStd.status).toBe(200);
    expect(editStd.body.data.address).toBe('99 New Park, Pune');
    expect(editStd.body.data.rollNo).toBe('12');

    // 4. Promote class
    const promoRes = await request
      .post('/api/v1/students/promote')
      .set('Host', 'core-school.localhost')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        fromClassId: cls1._id.toString(),
        toClassId: cls2._id.toString(),
        toSectionId: sec2._id.toString(),
      });
    expect(promoRes.status).toBe(200);
    expect(promoRes.body.data.promotedCount).toBe(1);

    // 5. Teacher auto Employee ID & Edit Teacher
    const empRes = await request
      .get('/api/v1/teachers/next-employee-id')
      .set('Host', 'core-school.localhost')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(empRes.status).toBe(200);
    expect(empRes.body.data.nextEmployeeId).toBe('TCH-001');

    const createTch = await request
      .post('/api/v1/teachers')
      .set('Host', 'core-school.localhost')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Kavita Verma',
        dob: '1988-02-14',
        mobile: '9222333444',
        qualification: 'M.Sc Maths',
        address: '10 Teachers Colony',
      });
    expect(createTch.status).toBe(201);
    expect(createTch.body.data.teacher.employeeId).toBe('TCH-001');

    const editTch = await request
      .put(`/api/v1/teachers/${createTch.body.data.teacher._id}`)
      .set('Host', 'core-school.localhost')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        address: '20 Campus Road',
        classes: [cls2._id.toString()],
      });
    expect(editTch.status).toBe(200);
    expect(editTch.body.data.address).toBe('20 Campus Road');
    expect(editTch.body.data.classes.length).toBe(1);
  });
});
