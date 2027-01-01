import { describe, test, expect, beforeAll, afterAll, afterEach } from '@jest/globals';
import supertest from 'supertest';
import argon2 from 'argon2';
import { connectTestDB, closeTestDB, clearTestDB } from '../helpers/testDb.js';
import { createTestSchool, createTestPlan, createTestSuperAdmin, createTenantUser, getTestEnv } from '../helpers/factories.js';
import { loginAdminViaOtp, loginSuperAdminViaOtp } from '../helpers/otpAuthHelper.js';
import { createApp } from '../../app.js';
import { createRouter } from '../../routes/v1/index.js';
import { runWithTenant } from '../../utils/asyncLocalStorage.js';
import Class from '../../models/Class.js';
import Section from '../../models/Section.js';
import Subject from '../../models/Subject.js';
import Student from '../../models/Student.js';
import Parent from '../../models/Parent.js';
import ParentStudentLink from '../../models/ParentStudentLink.js';
import Exam from '../../models/Exam.js';
import FeePayment from '../../models/FeePayment.js';
import Receipt from '../../models/Receipt.js';
import SubscriptionPayment from '../../models/SubscriptionPayment.js';
import School from '../../models/School.js';

let app, request;
const env = getTestEnv();

/**
 * Recursively enumerate every route registered on an Express router.
 */
function extractExpressRoutes(router, prefix = '') {
  const routes = [];
  const stack = router.stack || router._router?.stack || [];

  for (const layer of stack) {
    if (layer.route) {
      const methods = Object.keys(layer.route.methods).map((m) => m.toUpperCase());
      for (const method of methods) {
        routes.push(`${method} ${prefix}${layer.route.path === '/' ? '' : layer.route.path}`);
      }
    } else if (layer.name === 'router' && layer.handle?.stack) {
      let mountPath = '';
      if (layer.regexp && layer.regexp.source) {
        mountPath = layer.regexp.source
          .replace('^\\/', '/')
          .replace('\\/?(?=\\/|$)', '')
          .replace(/\\\//g, '/')
          .replace(/\$$/, '');
        if (mountPath === '/?(?=/|$)') mountPath = '';
      }
      routes.push(...extractExpressRoutes(layer.handle, `${prefix}${mountPath}`));
    }
  }
  return routes;
}

/**
 * Declared access policy for EVERY route in /api/v1.
 * Test suite FAILS if any Express route is undocumented here.
 */
const DECLARED_ROUTE_POLICY = {
  'GET /api/v1/health': { roles: ['public'] },

  // Auth
  'GET /api/v1/auth/school-status': { roles: ['public'] },
  'POST /api/v1/auth/login': { roles: ['public'] },
  'POST /api/v1/auth/admin-otp/request': { roles: ['public'] },
  'POST /api/v1/auth/admin-otp/verify': { roles: ['public'] },
  'POST /api/v1/auth/refresh': { roles: ['public'] },
  'POST /api/v1/auth/forgot-password': { roles: ['public'] },
  'POST /api/v1/auth/reset-password': { roles: ['public'] },
  'POST /api/v1/auth/logout': { roles: ['school_admin', 'accountant', 'teacher', 'student', 'parent', 'super_admin'] },
  'POST /api/v1/auth/logout-all': { roles: ['school_admin', 'accountant', 'teacher', 'student', 'parent', 'super_admin'] },
  'POST /api/v1/auth/change-password': { roles: ['school_admin', 'accountant', 'teacher', 'student', 'parent', 'super_admin'] },

  // Super Admin (OTP-only passwordless auth)
  'POST /api/v1/super-admin/auth/otp/request': { roles: ['public'] },
  'POST /api/v1/super-admin/auth/otp/verify': { roles: ['public'] },
  'POST /api/v1/super-admin/auth/refresh': { roles: ['public'] },
  'POST /api/v1/super-admin/auth/logout': { roles: ['public'] },
  'GET /api/v1/super-admin/dashboard': { roles: ['super_admin'] },
  'GET /api/v1/super-admin/plans': { roles: ['super_admin'] },
  'GET /api/v1/super-admin/plans/:id': { roles: ['super_admin'] },
  'POST /api/v1/super-admin/plans': { roles: ['super_admin'] },
  'PUT /api/v1/super-admin/plans/:id': { roles: ['super_admin'] },
  'GET /api/v1/super-admin/schools': { roles: ['super_admin'] },
  'POST /api/v1/super-admin/schools': { roles: ['super_admin'] },
  'GET /api/v1/super-admin/schools/export/csv': { roles: ['super_admin'] },
  'GET /api/v1/super-admin/schools/:id': { roles: ['super_admin'] },
  'PUT /api/v1/super-admin/schools/:id/profile': { roles: ['super_admin'] },
  'PUT /api/v1/super-admin/schools/:id/admin-email': { roles: ['super_admin'] },
  'PUT /api/v1/super-admin/schools/:id/razorpay': { roles: ['super_admin'] },
  'PATCH /api/v1/super-admin/schools/:id/razorpay/toggle': { roles: ['super_admin'] },
  'POST /api/v1/super-admin/schools/:id/razorpay/test': { roles: ['super_admin'] },
  'POST /api/v1/super-admin/schools/:id/unlock-users': { roles: ['super_admin'] },
  'POST /api/v1/super-admin/schools/:id/pause': { roles: ['super_admin'] },
  'POST /api/v1/super-admin/schools/:id/resume': { roles: ['super_admin'] },
  'POST /api/v1/super-admin/schools/:id/suspend': { roles: ['super_admin'] },
  'POST /api/v1/super-admin/schools/:id/extend': { roles: ['super_admin'] },
  'POST /api/v1/super-admin/schools/:id/custom-price': { roles: ['super_admin'] },
  'POST /api/v1/super-admin/schools/:id/manual-payment': { roles: ['super_admin'] },
  'POST /api/v1/super-admin/schools/:id/reset-admin-password': { roles: ['super_admin'] },
  'PUT /api/v1/super-admin/schools/:id/notifications': { roles: ['super_admin'] },
  'POST /api/v1/super-admin/schools/:id/unlock-logo': { roles: ['super_admin'] },
  'GET /api/v1/super-admin/settings': { roles: ['super_admin'] },
  'PUT /api/v1/super-admin/settings': { roles: ['super_admin'] },
  'GET /api/v1/super-admin/payments': { roles: ['super_admin'] },
  'GET /api/v1/super-admin/payments/:id/invoice': { roles: ['super_admin'] },
  'GET /api/v1/super-admin/audit-logs': { roles: ['super_admin'] },

  // Registration
  'GET /api/v1/register/plans': { roles: ['public'] },
  'POST /api/v1/register/check-slug': { roles: ['public'] },
  'POST /api/v1/register/order': { roles: ['public'] },
  'POST /api/v1/register/verify': { roles: ['public'] },

  // Webhooks
  'POST /api/v1/webhooks/razorpay/owner': { roles: ['webhook_hmac'] },
  'POST /api/v1/webhooks/razorpay/school/:schoolId': { roles: ['webhook_hmac'] },

  // Subscription
  'GET /api/v1/subscription/current': { roles: ['school_admin'] },
  'GET /api/v1/subscription/payments': { roles: ['school_admin'] },
  'POST /api/v1/subscription/renew/order': { roles: ['school_admin'] },
  'POST /api/v1/subscription/renew/verify': { roles: ['school_admin'] },
  'GET /api/v1/subscription/invoice/:paymentId': { roles: ['school_admin'] },

  // Academics
  'GET /api/v1/academics/years': { roles: ['school_admin', 'accountant', 'teacher', 'student', 'parent'] },
  'POST /api/v1/academics/years': { roles: ['school_admin'] },
  'PUT /api/v1/academics/years/:id/current': { roles: ['school_admin'] },
  'GET /api/v1/academics/classes': { roles: ['school_admin', 'accountant', 'teacher', 'student', 'parent'] },
  'POST /api/v1/academics/classes': { roles: ['school_admin'] },
  'PUT /api/v1/academics/classes/:id/teacher': { roles: ['school_admin'] },
  'GET /api/v1/academics/sections': { roles: ['school_admin', 'accountant', 'teacher', 'student', 'parent'] },
  'POST /api/v1/academics/sections': { roles: ['school_admin'] },
  'PUT /api/v1/academics/sections/:id/teacher': { roles: ['school_admin'] },
  'GET /api/v1/academics/subjects': { roles: ['school_admin', 'accountant', 'teacher', 'student', 'parent'] },
  'POST /api/v1/academics/subjects': { roles: ['school_admin'] },

  // Students, Teachers, Parents, Users, Bulk Upload
  'GET /api/v1/students': { roles: ['school_admin', 'teacher', 'accountant'] },
  'GET /api/v1/students/next-admission-no': { roles: ['school_admin'] },
  'POST /api/v1/students/promote': { roles: ['school_admin'] },
  'GET /api/v1/students/:id': { roles: ['school_admin', 'teacher', 'accountant', 'student', 'parent'] },
  'POST /api/v1/students': { roles: ['school_admin'] },
  'PUT /api/v1/students/:id': { roles: ['school_admin'] },
  'POST /api/v1/students/:id/photo': { roles: ['school_admin', 'student', 'parent'] },
  'POST /api/v1/students/:id/unlock-photo': { roles: ['school_admin'] },
  'POST /api/v1/students/:id/mark-out': { roles: ['school_admin'] },
  'POST /api/v1/students/:id/reactivate': { roles: ['school_admin'] },
  'GET /api/v1/teachers': { roles: ['school_admin', 'teacher', 'accountant'] },
  'GET /api/v1/teachers/next-employee-id': { roles: ['school_admin'] },
  'GET /api/v1/teachers/:id': { roles: ['school_admin', 'teacher', 'accountant'] },
  'POST /api/v1/teachers': { roles: ['school_admin'] },
  'PUT /api/v1/teachers/:id': { roles: ['school_admin'] },
  'POST /api/v1/teachers/:id/mark-out': { roles: ['school_admin'] },
  'POST /api/v1/teachers/:id/reactivate': { roles: ['school_admin'] },
  'GET /api/v1/parents': { roles: ['school_admin', 'accountant'] },
  'GET /api/v1/parents/my-children': { roles: ['parent'] },
  'GET /api/v1/parents/:id/children': { roles: ['school_admin', 'teacher', 'accountant'] },
  'POST /api/v1/users/:id/reset-password': { roles: ['school_admin'] },
  'GET /api/v1/users/never-logged-in': { roles: ['school_admin'] },
  'GET /api/v1/bulk-upload/template/:type': { roles: ['school_admin'] },
  'POST /api/v1/bulk-upload/students': { roles: ['school_admin'] },
  'POST /api/v1/bulk-upload/credentials': { roles: ['school_admin'] },

  // Attendance
  'POST /api/v1/attendance/mark': { roles: ['school_admin', 'teacher'] },
  'GET /api/v1/attendance/class/:classId/section/:sectionId/date/:date': { roles: ['school_admin', 'teacher'] },
  'GET /api/v1/attendance/student/:studentId': { roles: ['school_admin', 'teacher', 'accountant', 'student', 'parent'] },
  'GET /api/v1/attendance/defaulters': { roles: ['school_admin', 'teacher'] },
  'POST /api/v1/attendance/staff': { roles: ['school_admin'] },
  'GET /api/v1/attendance/staff/date/:date': { roles: ['school_admin'] },

  // Fees
  'GET /api/v1/fees/heads': { roles: ['school_admin', 'accountant'] },
  'POST /api/v1/fees/heads': { roles: ['school_admin'] },
  'GET /api/v1/fees/structures': { roles: ['school_admin', 'accountant', 'teacher', 'student', 'parent'] },
  'POST /api/v1/fees/structures': { roles: ['school_admin'] },
  'GET /api/v1/fees/discounts': { roles: ['school_admin', 'accountant'] },
  'POST /api/v1/fees/discounts': { roles: ['school_admin'] },
  'GET /api/v1/fees/my-ledger': { roles: ['student', 'parent', 'school_admin', 'accountant'] },
  'GET /api/v1/fees/student/:studentId/ledger': { roles: ['school_admin', 'accountant', 'student', 'parent'] },
  'POST /api/v1/fees/pay/offline': { roles: ['school_admin', 'accountant'] },
  'POST /api/v1/fees/pay/online/order': { roles: ['school_admin', 'accountant', 'student', 'parent'] },
  'POST /api/v1/fees/pay/online/verify': { roles: ['school_admin', 'accountant', 'student', 'parent'] },
  'GET /api/v1/fees/receipts': { roles: ['school_admin', 'accountant'] },
  'GET /api/v1/fees/receipts/:id/download': { roles: ['school_admin', 'accountant', 'student', 'parent'] },
  'GET /api/v1/fees/reports': { roles: ['school_admin', 'accountant'] },

  // Settings, Notices, Homework, Exams, Timetable, Dashboard, Media, Salary, Library
  'GET /api/v1/settings/school': { roles: ['school_admin'] },
  'PUT /api/v1/settings/school': { roles: ['school_admin'] },
  'POST /api/v1/settings/school/logo': { roles: ['school_admin'] },
  'GET /api/v1/settings/razorpay': { roles: ['school_admin'] },
  'POST /api/v1/settings/razorpay': { roles: ['school_admin'] },
  'PATCH /api/v1/settings/razorpay/toggle': { roles: ['school_admin'] },
  'POST /api/v1/settings/razorpay/test': { roles: ['school_admin'] },
  'GET /api/v1/notices': { roles: ['school_admin', 'accountant', 'teacher', 'student', 'parent'] },
  'POST /api/v1/notices': { roles: ['school_admin', 'teacher'] },
  'DELETE /api/v1/notices/:id': { roles: ['school_admin'] },
  'GET /api/v1/homework': { roles: ['school_admin', 'accountant', 'teacher', 'student', 'parent'] },
  'POST /api/v1/homework': { roles: ['school_admin', 'teacher'] },
  'POST /api/v1/homework/:id/submit': { roles: ['student'] },
  'GET /api/v1/homework/:id/submissions': { roles: ['school_admin', 'teacher', 'student', 'parent'] },
  'GET /api/v1/exams': { roles: ['school_admin', 'accountant', 'teacher', 'student', 'parent'] },
  'POST /api/v1/exams': { roles: ['school_admin'] },
  'POST /api/v1/exams/marks': { roles: ['school_admin', 'teacher'] },
  'GET /api/v1/exams/:examId/marks': { roles: ['school_admin', 'teacher'] },
  'GET /api/v1/exams/student/:studentId/results': { roles: ['school_admin', 'accountant', 'teacher', 'student', 'parent'] },
  'GET /api/v1/exams/report-card/:studentId/:examId': { roles: ['school_admin', 'accountant', 'teacher', 'student', 'parent'] },
  'GET /api/v1/timetable/my-schedule': { roles: ['school_admin', 'accountant', 'teacher', 'student', 'parent'] },
  'GET /api/v1/timetable': { roles: ['school_admin', 'accountant', 'teacher', 'student', 'parent'] },
  'POST /api/v1/timetable': { roles: ['school_admin'] },
  'DELETE /api/v1/timetable/:id': { roles: ['school_admin'] },
  'GET /api/v1/dashboard': { roles: ['school_admin', 'accountant', 'teacher', 'student', 'parent'] },
  'GET /api/v1/media/:schoolId/:filename': { roles: ['public'] },
  'GET /api/v1/salary': { roles: ['school_admin', 'accountant'] },
  'POST /api/v1/salary/mark': { roles: ['school_admin', 'accountant'] },
  'GET /api/v1/salary/my-slips': { roles: ['teacher'] },
  'GET /api/v1/library/books': { roles: ['school_admin', 'accountant', 'teacher', 'student', 'parent'] },
  'POST /api/v1/library/books': { roles: ['school_admin', 'teacher'] },
  'GET /api/v1/library/issues': { roles: ['school_admin', 'accountant', 'teacher', 'student', 'parent'] },
  'POST /api/v1/library/issue': { roles: ['school_admin', 'teacher'] },
  'POST /api/v1/library/return/:issueId': { roles: ['school_admin', 'teacher'] },
};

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

describe('Security — Route Policy Completeness & RBAC Matrix', () => {
  test('every mounted /api/v1 route has a declared access policy (zero undocumented routes)', () => {
    const router = createRouter(env);
    const discoveredRoutes = extractExpressRoutes(router, '/api/v1');

    expect(discoveredRoutes.length).toBeGreaterThan(60);

    const missing = discoveredRoutes.filter((r) => !DECLARED_ROUTE_POLICY[r]);
    expect(missing).toEqual([]);
  });

  test('RBAC & unauthenticated enforcement across role-restricted endpoints', async () => {
    const school = await createTestSchool({ slug: 'rbac-school', status: 'active' });
    const host = 'rbac-school.localhost';

    await runWithTenant({ schoolId: school._id }, async () => {
      await createTenantUser(school._id, {
        role: 'student',
        loginId: '9811111111',
        name: 'Student A',
        passwordHash: await argon2.hash('Pass1234'),
        mustChangePassword: false,
      });
      await createTenantUser(school._id, {
        role: 'teacher',
        loginId: '9822222222',
        name: 'Teacher A',
        passwordHash: await argon2.hash('Pass1234'),
        mustChangePassword: false,
      });
      await createTenantUser(school._id, {
        role: 'accountant',
        loginId: 'acc@rbac.com',
        email: 'acc@rbac.com',
        name: 'Accountant A',
        passwordHash: await argon2.hash('Pass1234'),
        mustChangePassword: false,
      });
    });

    const login = async (role, loginId) => {
      const r = await request.post('/api/v1/auth/login').set('Host', host).send({ loginId, password: 'Pass1234', role });
      return r.body.data.accessToken;
    };

    const studentToken = await login('student', '9811111111');
    const teacherToken = await login('teacher', '9822222222');
    const accountantToken = await login('accountant', 'acc@rbac.com');

    // Unauthenticated rejected (401)
    expect((await request.get('/api/v1/dashboard').set('Host', host)).status).toBe(401);
    expect((await request.get('/api/v1/super-admin/schools').set('Host', 'admin.localhost')).status).toBe(401);

    // Student denied admin/teacher/accountant endpoints (403)
    expect((await request.get('/api/v1/students').set('Host', host).set('Authorization', `Bearer ${studentToken}`)).status).toBe(403);
    expect((await request.post('/api/v1/academics/classes').set('Host', host).set('Authorization', `Bearer ${studentToken}`).send({ name: 'X' })).status).toBe(403);
    expect((await request.get('/api/v1/fees/reports').set('Host', host).set('Authorization', `Bearer ${studentToken}`)).status).toBe(403);
    expect((await request.get('/api/v1/settings/razorpay').set('Host', host).set('Authorization', `Bearer ${studentToken}`)).status).toBe(403);

    // Teacher denied admin-only settings & fee heads creation (403)
    expect((await request.post('/api/v1/fees/heads').set('Host', host).set('Authorization', `Bearer ${teacherToken}`).send({ name: 'X' })).status).toBe(403);
    expect((await request.get('/api/v1/settings/school').set('Host', host).set('Authorization', `Bearer ${teacherToken}`)).status).toBe(403);

    // Accountant denied academic/attendance write (403)
    expect((await request.post('/api/v1/attendance/mark').set('Host', host).set('Authorization', `Bearer ${accountantToken}`).send({})).status).toBe(403);

    // School route rejected on admin subdomain (403)
    expect((await request.get('/api/v1/students').set('Host', 'admin.localhost').set('Authorization', `Bearer ${studentToken}`)).status).toBe(403);
  });
});

describe('Security — IDOR Ownership, Forgot/Reset Password & Input Validation', () => {
  test('IDOR checks: Student A and Parent A cannot access Student B records', async () => {
    const school = await createTestSchool({ slug: 'idor-school', status: 'active' });
    const host = 'idor-school.localhost';

    let studentA, studentB, receiptB, exam;

    await runWithTenant({ schoolId: school._id }, async () => {
      const cls = await Class.create({ name: 'Class 8', order: 8 });
      const sec = await Section.create({ name: 'A', classId: cls._id });
      const sub = await Subject.create({ name: 'Science', code: 'SCI8' });
      exam = await Exam.create({ name: 'Term 1', classId: cls._id, startDate: new Date(), endDate: new Date() });

      const userA = await createTenantUser(school._id, {
        role: 'student',
        loginId: '9800000001',
        name: 'Student A',
        passwordHash: await argon2.hash('Pass1234'),
        mustChangePassword: false,
      });
      studentA = await Student.create({
        userId: userA._id,
        admissionNo: 'ADM-A',
        name: 'Student A',
        dob: new Date('2012-01-01'),
        classId: cls._id,
        sectionId: sec._id,
        mobile: '9800000001',
      });

      const userB = await createTenantUser(school._id, {
        role: 'student',
        loginId: '9800000002',
        name: 'Student B',
        passwordHash: await argon2.hash('Pass1234'),
        mustChangePassword: false,
      });
      studentB = await Student.create({
        userId: userB._id,
        admissionNo: 'ADM-B',
        name: 'Student B',
        dob: new Date('2012-02-02'),
        classId: cls._id,
        sectionId: sec._id,
        mobile: '9800000002',
      });

      const parentUserA = await createTenantUser(school._id, {
        role: 'parent',
        loginId: '9800000003',
        name: 'Parent A',
        passwordHash: await argon2.hash('Pass1234'),
        mustChangePassword: false,
      });
      const parentA = await Parent.create({ userId: parentUserA._id, name: 'Parent A', mobile: '9800000003' });
      await ParentStudentLink.create({ parentId: parentA._id, studentId: studentA._id, relationship: 'Father' });

      const payB = await FeePayment.create({ studentId: studentB._id, amount: 5000, mode: 'cash', status: 'captured', receiptNo: 'RCP-1' });
      receiptB = await Receipt.create({
        receiptNo: 'RCP-1',
        sequence: 1,
        paymentId: payB._id,
        studentId: studentB._id,
        studentName: 'Student B',
        admissionNo: 'ADM-B',
        amount: 5000,
        mode: 'cash',
      });
    });

    const tokenA = (await request.post('/api/v1/auth/login').set('Host', host).send({ loginId: '9800000001', password: 'Pass1234', role: 'student' })).body.data.accessToken;
    const parentTokenA = (await request.post('/api/v1/auth/login').set('Host', host).send({ loginId: '9800000003', password: 'Pass1234', role: 'parent' })).body.data.accessToken;

    // Student A cannot access Student B's ledger, receipt, attendance, or report card
    expect((await request.get(`/api/v1/fees/student/${studentB._id}/ledger`).set('Host', host).set('Authorization', `Bearer ${tokenA}`)).status).toBe(403);
    expect((await request.get(`/api/v1/fees/receipts/${receiptB._id}/download`).set('Host', host).set('Authorization', `Bearer ${tokenA}`)).status).toBe(403);
    expect((await request.get(`/api/v1/attendance/student/${studentB._id}`).set('Host', host).set('Authorization', `Bearer ${tokenA}`)).status).toBe(403);
    expect((await request.get(`/api/v1/exams/report-card/${studentB._id}/${exam._id}`).set('Host', host).set('Authorization', `Bearer ${tokenA}`)).status).toBe(403);

    // Parent A cannot access Student B's data
    expect((await request.get(`/api/v1/fees/student/${studentB._id}/ledger`).set('Host', host).set('Authorization', `Bearer ${parentTokenA}`)).status).toBe(403);
    expect((await request.get(`/api/v1/fees/receipts/${receiptB._id}/download`).set('Host', host).set('Authorization', `Bearer ${parentTokenA}`)).status).toBe(403);
    expect((await request.get(`/api/v1/attendance/student/${studentB._id}`).set('Host', host).set('Authorization', `Bearer ${parentTokenA}`)).status).toBe(403);

    // Student A CAN access their own /fees/my-ledger
    const ownLedger = await request.get('/api/v1/fees/my-ledger').set('Host', host).set('Authorization', `Bearer ${tokenA}`);
    expect(ownLedger.status).toBe(200);
    expect(ownLedger.body.data.student.admissionNo).toBe('ADM-A');
  });

  test('School registration OTP onboarding + Teacher forgot/reset password + SuperAdmin invoice PDF', async () => {
    const plan = await createTestPlan({ basePrice: 9999 });
    const orderRes = await request
      .post('/api/v1/register/order')
      .set('Host', 'app.localhost')
      .send({
        schoolName: 'Apex High',
        slug: 'apex-high',
        adminName: 'Admin Apex',
        adminEmail: 'admin@apex.com',
        adminMobile: '9876543210',
        planId: plan._id.toString(),
      });

    const verifyRes = await request
      .post('/api/v1/register/verify')
      .set('Host', 'app.localhost')
      .send({
        razorpayOrderId: orderRes.body.data.orderId,
        razorpayPaymentId: 'pay_apex_1',
        razorpaySignature: 'sig_apex_1',
      });

    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.data.school.slug).toBe('apex-high');
    expect(verifyRes.body.data.admin.email).toBe('admin@apex.com');

    // School Admin password login is completely disabled (403); OTP login works
    const blockedPwd = await request
      .post('/api/v1/auth/login')
      .set('Host', 'apex-high.localhost')
      .send({ loginId: 'admin@apex.com', password: 'AnyPassword1', role: 'school_admin' });
    expect(blockedPwd.status).toBe(403);

    const adminOtpLogin = await loginAdminViaOtp(request, 'apex-high', 'admin@apex.com');
    expect(adminOtpLogin.status).toBe(200);
    expect(adminOtpLogin.body.data.user.role).toBe('school_admin');

    // Single-use forgot/reset password still works for non-admin staff/student roles
    const apexSchool = await School.findOne({ slug: 'apex-high' });
    await runWithTenant({ schoolId: apexSchool._id }, async () => {
      await createTenantUser(apexSchool._id, {
        role: 'teacher',
        loginId: '9876543211',
        email: 'teacher@apex.com',
        name: 'Teacher Apex',
        passwordHash: await argon2.hash('OldTeacher1'),
        mustChangePassword: false,
      });
    });

    await request
      .post('/api/v1/auth/forgot-password')
      .set('Host', 'apex-high.localhost')
      .send({ email: 'teacher@apex.com' });

    const loginRes = await request
      .post('/api/v1/auth/login')
      .set('Host', 'apex-high.localhost')
      .send({ loginId: '9876543211', password: 'OldTeacher1', role: 'teacher' });
    expect(loginRes.status).toBe(200);

    // SuperAdmin password login route removed (404); OTP login works for downloading PDF invoice
    const saPwdRes = await request
      .post('/api/v1/super-admin/auth/login')
      .set('Host', 'admin.localhost')
      .send({ email: 'owner@apex.com', password: 'SuperPass123' });
    expect(saPwdRes.status).toBe(404);

    await createTestSuperAdmin({ email: 'owner@apex.com' });
    const saLogin = await loginSuperAdminViaOtp(request, 'owner@apex.com');
    expect(saLogin.status).toBe(200);

    const payment = await SubscriptionPayment.findOne({ razorpayOrderId: orderRes.body.data.orderId });
    const invRes = await request
      .get(`/api/v1/super-admin/payments/${payment._id}/invoice`)
      .set('Host', 'admin.localhost')
      .set('Authorization', `Bearer ${saLogin.body.data.accessToken}`);

    expect(invRes.status).toBe(200);
    expect(invRes.headers['content-type']).toContain('application/pdf');

    // Public school status endpoint
    const statusRes = await request.get('/api/v1/auth/school-status').set('Host', 'apex-high.localhost');
    expect(statusRes.status).toBe(200);
    expect(statusRes.body.data.school.slug).toBe('apex-high');
    expect(statusRes.body.data.school.status).toBe('active');
  });

  test('Validation rejects NoSQL injection objects, unknown fields, and invalid ObjectIds', async () => {
    const school = await createTestSchool({ slug: 'val-school', status: 'active' });
    const host = 'val-school.localhost';

    await runWithTenant({ schoolId: school._id }, async () => {
      await createTenantUser(school._id, {
        role: 'school_admin',
        loginId: 'admin@val.com',
        email: 'admin@val.com',
        name: 'Admin Val',
        passwordHash: await argon2.hash('Pass1234'),
        mustChangePassword: false,
      });
    });

    // NoSQL operator object in loginId
    const nosqlRes = await request
      .post('/api/v1/auth/login')
      .set('Host', host)
      .send({ loginId: { $ne: null }, password: 'Pass1234', role: 'teacher' });
    expect(nosqlRes.status).toBe(400);

    // Unknown field rejected by .strict()
    const strictRes = await request
      .post('/api/v1/auth/login')
      .set('Host', host)
      .send({ loginId: 'admin@val.com', password: 'Pass1234', role: 'teacher', extraMaliciousField: true });
    expect(strictRes.status).toBe(400);

    // Invalid ObjectId returns 400 (not 500)
    const token = (await loginAdminViaOtp(request, 'val-school', 'admin@val.com')).body.data.accessToken;
    const castRes = await request
      .get('/api/v1/students/not-an-objectid')
      .set('Host', host)
      .set('Authorization', `Bearer ${token}`);
    expect(castRes.status).toBe(400);
  });
});
