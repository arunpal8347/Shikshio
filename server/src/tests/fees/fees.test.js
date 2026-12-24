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
import Class from '../../models/Class.js';
import Section from '../../models/Section.js';
import FeeHead from '../../models/FeeHead.js';
import FeeStructure from '../../models/FeeStructure.js';
import Discount from '../../models/Discount.js';
import StudentFeeAccount from '../../models/StudentFeeAccount.js';
import FeePayment from '../../models/FeePayment.js';
import Receipt from '../../models/Receipt.js';
import SchoolPaymentSettings from '../../models/SchoolPaymentSettings.js';
import Parent from '../../models/Parent.js';
import NotificationLog from '../../models/NotificationLog.js';
import PlatformSettings from '../../models/PlatformSettings.js';
import { setTransporter } from '../../services/emailService.js';
import { decrypt } from '../../utils/crypto.js';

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

async function setupFeeTestEnv() {
  const school = await createTestSchool({ slug: 'fee-school', status: 'active' });

  let adminUser, accountantUser, studentUser, parentUser;
  let cls, sec, student;

  await runWithTenant({ schoolId: school._id }, async () => {
    // School Admin
    adminUser = await createTenantUser(school._id, {
      role: 'school_admin',
      loginId: 'admin@feeschool.com',
      email: 'admin@feeschool.com',
      passwordHash: await argon2.hash('Pass123'),
      mustChangePassword: false,
    });

    // Accountant
    accountantUser = await createTenantUser(school._id, {
      role: 'accountant',
      loginId: 'accountant@feeschool.com',
      email: 'accountant@feeschool.com',
      passwordHash: await argon2.hash('Pass123'),
      mustChangePassword: false,
    });

    // Class & Section
    cls = await Class.create({ name: 'Grade 10', order: 10 });
    sec = await Section.create({ name: 'A', classId: cls._id });

    // Student
    studentUser = await createTenantUser(school._id, {
      role: 'student',
      loginId: '9877777777',
      name: 'Rohan Mehra',
      passwordHash: await argon2.hash('Pass123'),
      mustChangePassword: false,
    });

    student = await Student.create({
      userId: studentUser._id,
      admissionNo: 'ADM-FEE-01',
      name: 'Rohan Mehra',
      dob: new Date('2008-05-15'),
      classId: cls._id,
      sectionId: sec._id,
      mobile: '9877777777',
      status: 'active',
    });

    // Parent
    parentUser = await createTenantUser(school._id, {
      role: 'parent',
      loginId: '9888888888',
      name: 'Sunil Mehra',
      passwordHash: await argon2.hash('Pass123'),
      mustChangePassword: false,
    });
  });

  const adminLogin = await loginAdminViaOtp(request, 'fee-school', 'admin@feeschool.com');

  const accountantLogin = await request
    .post('/api/v1/auth/login')
    .set('Host', 'fee-school.localhost')
    .send({ loginId: 'accountant@feeschool.com', password: 'Pass123', role: 'accountant' });

  const studentLogin = await request
    .post('/api/v1/auth/login')
    .set('Host', 'fee-school.localhost')
    .send({ loginId: '9877777777', password: 'Pass123', role: 'student' });

  return {
    school,
    cls,
    sec,
    student,
    adminToken: adminLogin.body.data.accessToken,
    accountantToken: accountantLogin.body.data.accessToken,
    studentToken: studentLogin.body.data.accessToken,
  };
}

describe('Phase 6: School Razorpay Settings (Encrypted & Form-Style)', () => {
  test('save credentials encrypted and verify secrets are never returned in plain text', async () => {
    const ctx = await setupFeeTestEnv();

    const saveRes = await request
      .post('/api/v1/settings/razorpay')
      .set('Host', 'fee-school.localhost')
      .set('Authorization', `Bearer ${ctx.adminToken}`)
      .send({
        keyId: 'rzp_live_abcdef1234567890',
        keySecret: 'super_secret_key_9999',
        webhookSecret: 'super_secret_webhook_8888',
        mode: 'live',
      });

    expect(saveRes.status).toBe(200);
    expect(saveRes.body.data.isConfigured).toBe(true);
    expect(saveRes.body.data.maskedKeyId).toBe('********7890');
    // Secret must NEVER be returned in response!
    expect(saveRes.body.data.keySecret).toBeUndefined();
    expect(saveRes.body.data.webhookSecret).toBeUndefined();

    // Verify stored in DB encrypted
    const dbSettings = await runWithTenant({ schoolId: ctx.school._id }, async () => {
      return SchoolPaymentSettings.findOne({});
    });
    expect(dbSettings.encryptedKeyId).not.toBe('rzp_live_abcdef1234567890');
    expect(decrypt(dbSettings.encryptedKeyId, env.ENCRYPTION_KEY)).toBe('rzp_live_abcdef1234567890');
    expect(decrypt(dbSettings.encryptedKeySecret, env.ENCRYPTION_KEY)).toBe('super_secret_key_9999');

    // GET settings endpoint returns masked credentials and exact webhook URL
    const getRes = await request
      .get('/api/v1/settings/razorpay')
      .set('Host', 'fee-school.localhost')
      .set('Authorization', `Bearer ${ctx.adminToken}`);

    expect(getRes.status).toBe(200);
    expect(getRes.body.data.maskedKeyId).toBe('********7890');
    expect(getRes.body.data.keySecret).toBeUndefined();
    expect(getRes.body.data.webhookUrl).toContain(`/api/v1/webhooks/razorpay/school/${ctx.school._id}`);
  });

  test('test connection endpoint validates school credentials', async () => {
    const ctx = await setupFeeTestEnv();

    await request
      .post('/api/v1/settings/razorpay')
      .set('Host', 'fee-school.localhost')
      .set('Authorization', `Bearer ${ctx.adminToken}`)
      .send({
        keyId: 'rzp_test_testkey123',
        keySecret: 'testsecret123',
        webhookSecret: 'webhooksecret123',
        mode: 'test',
      });

    const testRes = await request
      .post('/api/v1/settings/razorpay/test')
      .set('Host', 'fee-school.localhost')
      .set('Authorization', `Bearer ${ctx.adminToken}`);

    expect(testRes.status).toBe(200);
    expect(testRes.body.data.testResult).toContain('successful');
  });
});

describe('Phase 6: Fee Structures, Discounts & Offline Payment', () => {
  test('create fee head, structure, grant discount, and record offline payment', async () => {
    const ctx = await setupFeeTestEnv();

    // 1. Create fee head
    const headRes = await request
      .post('/api/v1/fees/heads')
      .set('Host', 'fee-school.localhost')
      .set('Authorization', `Bearer ${ctx.adminToken}`)
      .send({
        name: 'Tuition Fee',
        type: 'tuition',
      });

    expect(headRes.status).toBe(201);
    const feeHeadId = headRes.body.data._id;

    // 2. Create fee structure for Grade 10
    const structRes = await request
      .post('/api/v1/fees/structures')
      .set('Host', 'fee-school.localhost')
      .set('Authorization', `Bearer ${ctx.adminToken}`)
      .send({
        classId: ctx.cls._id.toString(),
        feeHeadId,
        amount: 5000,
        term: 'monthly',
        dueDate: '2024-10-10T00:00:00.000Z',
      });

    expect(structRes.status).toBe(201);

    // 3. Grant discount to student
    const discRes = await request
      .post('/api/v1/fees/discounts')
      .set('Host', 'fee-school.localhost')
      .set('Authorization', `Bearer ${ctx.adminToken}`)
      .send({
        studentId: ctx.student._id.toString(),
        feeHeadId,
        name: 'Merit Scholarship',
        type: 'fixed',
        value: 500,
        reason: 'Top ranker in class',
      });

    expect(discRes.status).toBe(201);

    // 4. Record offline fee payment by accountant
    const payRes = await request
      .post('/api/v1/fees/pay/offline')
      .set('Host', 'fee-school.localhost')
      .set('Authorization', `Bearer ${ctx.accountantToken}`)
      .send({
        studentId: ctx.student._id.toString(),
        amount: 4500,
        mode: 'cash',
        reference: 'CASH-REC-001',
        itemizedAllocations: [
          { feeHeadId, feeHeadName: 'Tuition Fee', amount: 4500 },
        ],
      });

    expect(payRes.status).toBe(201);
    expect(payRes.body.data.receipt.receiptNo).toBeDefined();
    expect(payRes.body.data.receipt.sequence).toBe(1);

    const receiptId = payRes.body.data.receipt._id;

    // Verify student fee account updated
    const account = await runWithTenant({ schoolId: ctx.school._id }, async () => {
      return StudentFeeAccount.findOne({ studentId: ctx.student._id });
    });
    expect(account.totalPaid).toBe(4500);

    // 5. Download receipt PDF
    const pdfRes = await request
      .get(`/api/v1/fees/receipts/${receiptId}/download`)
      .set('Host', 'fee-school.localhost')
      .set('Authorization', `Bearer ${ctx.studentToken}`);

    expect(pdfRes.status).toBe(200);
    expect(pdfRes.header['content-type']).toContain('application/pdf');
    // PDF Magic bytes
    expect(pdfRes.body.subarray(0, 5).toString()).toBe('%PDF-');
  });

  test('receipt numbering is sequential per school', async () => {
    const ctx = await setupFeeTestEnv();

    const pay1 = await request
      .post('/api/v1/fees/pay/offline')
      .set('Host', 'fee-school.localhost')
      .set('Authorization', `Bearer ${ctx.adminToken}`)
      .send({ studentId: ctx.student._id.toString(), amount: 1000, mode: 'cash' });

    const pay2 = await request
      .post('/api/v1/fees/pay/offline')
      .set('Host', 'fee-school.localhost')
      .set('Authorization', `Bearer ${ctx.adminToken}`)
      .send({ studentId: ctx.student._id.toString(), amount: 1000, mode: 'upi' });

    expect(pay1.status).toBe(201);
    expect(pay1.body.data.receipt.sequence).toBe(1);

    expect(pay2.status).toBe(201);
    expect(pay2.body.data.receipt.sequence).toBe(2);
    expect(pay1.body.data.receipt.receiptNo).not.toBe(pay2.body.data.receipt.receiptNo);
  });
});

describe('Phase 6: Online Payment & School Webhooks', () => {
  test('online payment rejected if school has not configured Razorpay', async () => {
    const ctx = await setupFeeTestEnv();

    // No credentials configured yet
    const res = await request
      .post('/api/v1/fees/pay/online/order')
      .set('Host', 'fee-school.localhost')
      .set('Authorization', `Bearer ${ctx.studentToken}`)
      .send({ studentId: ctx.student._id.toString(), amount: 2000 });

    expect(res.status).toBe(400);
    expect(res.body.message).toContain('Online payment not enabled');
  });

  test('online payment flow with school credentials and webhook verification', async () => {
    const ctx = await setupFeeTestEnv();

    // 1. Configure school Razorpay
    await request
      .post('/api/v1/settings/razorpay')
      .set('Host', 'fee-school.localhost')
      .set('Authorization', `Bearer ${ctx.adminToken}`)
      .send({
        keyId: 'rzp_test_school_123',
        keySecret: 'school_secret_123',
        webhookSecret: 'school_webhook_secret_123',
        mode: 'test',
      });

    // 2. Student creates online order
    const orderRes = await request
      .post('/api/v1/fees/pay/online/order')
      .set('Host', 'fee-school.localhost')
      .set('Authorization', `Bearer ${ctx.studentToken}`)
      .send({ studentId: ctx.student._id.toString(), amount: 3500 });

    expect(orderRes.status).toBe(200);
    expect(orderRes.body.data.orderId).toBeDefined();
    const orderId = orderRes.body.data.orderId;

    // 3. Webhook from school's Razorpay account
    const webhookPayload = {
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: 'pay_school_fee_999',
            order_id: orderId,
            amount: 350000, // paise
            status: 'captured',
          },
        },
      },
    };

    const webhookRes = await request
      .post(`/api/v1/webhooks/razorpay/school/${ctx.school._id}`)
      .set('Host', 'fee-school.localhost')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', 'valid_test_signature')
      .send(JSON.stringify(webhookPayload));

    expect(webhookRes.status).toBe(200);
    expect(webhookRes.body.message).toContain('processed');

    // Verify payment captured in DB and receipt created
    const payment = await runWithTenant({ schoolId: ctx.school._id }, async () => {
      return FeePayment.findOne({ razorpayOrderId: orderId });
    });
    expect(payment.status).toBe('captured');
    expect(payment.receiptId).toBeDefined();

    // Verify ledger balance updated
    const account = await runWithTenant({ schoolId: ctx.school._id }, async () => {
      return StudentFeeAccount.findOne({ studentId: ctx.student._id });
    });
    expect(account.totalPaid).toBe(3500);

    // 4. Replay webhook (idempotency test)
    const replayRes = await request
      .post(`/api/v1/webhooks/razorpay/school/${ctx.school._id}`)
      .set('Host', 'fee-school.localhost')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', 'valid_test_signature')
      .send(JSON.stringify(webhookPayload));

    expect(replayRes.status).toBe(200);
    expect(replayRes.body.message).toContain('Already processed');
  });

  test('fee reports endpoint returns collection summary', async () => {
    const ctx = await setupFeeTestEnv();

    const repRes = await request
      .get('/api/v1/fees/reports')
      .set('Host', 'fee-school.localhost')
      .set('Authorization', `Bearer ${ctx.accountantToken}`);

    expect(repRes.status).toBe(200);
    expect(repRes.body.data.totalCollections).toBeDefined();
    expect(repRes.body.data.onlineVsOffline).toBeDefined();
  });

  test('fee payment triggers parent receipt email by default and respects global/school disable', async () => {
    const ctx = await setupFeeTestEnv();

    const sentMessages = [];
    setTransporter({
      sendMail: async (opts) => {
        sentMessages.push(opts);
        return { messageId: `mock-${Date.now()}` };
      },
    });
    await runWithTenant({ schoolId: ctx.school._id }, async () => {
      const parentUser = await User.findOne({ role: 'parent' });
      const parent = await Parent.create({
        userId: parentUser._id,
        name: 'Sunil Mehra',
        mobile: '9888888888',
        email: 'parent.receipt@test.com',
      });
      await Student.updateOne({ _id: ctx.student._id }, { $set: { parentId: parent._id } });
    });

    // 1. Default: feeReceiptEmailEnabled is true -> sends email and logs NotificationLog
    const pay1 = await request
      .post('/api/v1/fees/pay/offline')
      .set('Host', 'fee-school.localhost')
      .set('Authorization', `Bearer ${ctx.accountantToken}`)
      .send({ studentId: ctx.student._id.toString(), amount: 500, mode: 'cash' });
    expect(pay1.status).toBe(201);

    await new Promise((r) => setTimeout(r, 150));
    expect(sentMessages.length).toBe(1);
    expect(sentMessages[0].to).toBe('parent.receipt@test.com');

    // 2. Super Admin turns OFF feeReceiptEmailEnabled globally -> no email sent
    await PlatformSettings.findOneAndUpdate(
      { key: 'global' },
      { $set: { feeReceiptEmailEnabled: false } },
      { upsert: true }
    );

    const pay2 = await request
      .post('/api/v1/fees/pay/offline')
      .set('Host', 'fee-school.localhost')
      .set('Authorization', `Bearer ${ctx.accountantToken}`)
      .send({ studentId: ctx.student._id.toString(), amount: 300, mode: 'upi' });
    expect(pay2.status).toBe(201);

    await new Promise((r) => setTimeout(r, 100));
    expect(sentMessages.length).toBe(1);

    const receiptLogs = await runWithTenant({ schoolId: ctx.school._id }, async () => {
      return NotificationLog.find({ studentId: ctx.student._id, type: 'fee_receipt' });
    });
    expect(receiptLogs.length).toBe(1);
    setTransporter(null);
  });
});
