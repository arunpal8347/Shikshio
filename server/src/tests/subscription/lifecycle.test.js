import { describe, test, expect, beforeAll, afterAll, afterEach } from '@jest/globals';
import supertest from 'supertest';
import { connectTestDB, closeTestDB, clearTestDB } from '../helpers/testDb.js';
import { createTestSchool, createTestPlan, createTenantUser, getTestEnv } from '../helpers/factories.js';
import { loginAdminViaOtp } from '../helpers/otpAuthHelper.js';
import { createApp } from '../../app.js';
import { runWithTenant } from '../../utils/asyncLocalStorage.js';
import School from '../../models/School.js';
import User from '../../models/User.js';
import SubscriptionPayment from '../../models/SubscriptionPayment.js';
import Plan from '../../models/Plan.js';
import { checkExpiredSubscriptions, cleanupStalePendingOrders } from '../../jobs/subscriptionJobs.js';
import { generateSubscriptionInvoicePDF } from '../../services/pdfService.js';
import argon2 from 'argon2';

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

describe('Phase 3: Registration & Onboarding', () => {
  test('public plans endpoint returns active plans with calculated effective price', async () => {
    await createTestPlan({
      name: 'Standard Plan',
      basePrice: 15999,
      offerPrice: 9999,
      offerEndsAt: new Date(Date.now() + 86400000), // active offer
    });
    await createTestPlan({
      name: 'Old Plan',
      basePrice: 12000,
      offerPrice: 8000,
      offerEndsAt: new Date(Date.now() - 86400000), // expired offer
    });

    const res = await request
      .get('/api/v1/register/plans')
      .set('Host', 'app.localhost');

    expect(res.status).toBe(200);
    expect(res.body.data.length).toBe(2);

    const standard = res.body.data.find((p) => p.name === 'Standard Plan');
    expect(standard.effectivePrice).toBe(9999);

    const old = res.body.data.find((p) => p.name === 'Old Plan');
    expect(old.effectivePrice).toBe(12000); // base price because offer expired
  });

  test('slug availability check', async () => {
    await createTestSchool({ slug: 'taken-slug' });

    // Taken slug
    const res1 = await request
      .post('/api/v1/register/check-slug')
      .set('Host', 'app.localhost')
      .send({ slug: 'taken-slug' });

    expect(res1.status).toBe(200);
    expect(res1.body.data.available).toBe(false);

    // Available slug
    const res2 = await request
      .post('/api/v1/register/check-slug')
      .set('Host', 'app.localhost')
      .send({ slug: 'available-school' });

    expect(res2.status).toBe(200);
    expect(res2.body.data.available).toBe(true);

    // Reserved slug
    const res3 = await request
      .post('/api/v1/register/check-slug')
      .set('Host', 'app.localhost')
      .send({ slug: 'admin' });

    expect(res3.status).toBe(400);
  });

  test('create order calculates price server-side and ignores client tampering', async () => {
    const plan = await createTestPlan({ basePrice: 15999, offerPrice: 9999 });

    const res = await request
      .post('/api/v1/register/order')
      .set('Host', 'app.localhost')
      .send({
        schoolName: 'New Horizon School',
        slug: 'new-horizon',
        adminName: 'Principal Sharma',
        adminEmail: 'principal@newhorizon.com',
        adminMobile: '9876543210',
        planId: plan._id.toString(),
        amount: 1, // Client trying to tamper price
      });

    expect(res.status).toBe(200);
    expect(res.body.data.amount).toBe(9999); // Server recomputed to 9999!
    expect(res.body.data.orderId).toBeDefined();

    const storedPayment = await SubscriptionPayment.findOne({ razorpayOrderId: res.body.data.orderId });
    expect(storedPayment).toBeDefined();
    expect(storedPayment.amount).toBe(9999);
    expect(storedPayment.status).toBe('pending');
  });

  test('verify payment activates school and creates school admin account', async () => {
    const plan = await createTestPlan({ basePrice: 15999, offerPrice: 9999, durationDays: 365 });

    const orderRes = await request
      .post('/api/v1/register/order')
      .set('Host', 'app.localhost')
      .send({
        schoolName: 'Sunrise Academy',
        slug: 'sunrise-academy',
        adminName: 'Principal Anita',
        adminEmail: 'anita@sunrise.com',
        adminMobile: '9876543211',
        planId: plan._id.toString(),
      });

    const orderId = orderRes.body.data.orderId;

    const verifyRes = await request
      .post('/api/v1/register/verify')
      .set('Host', 'app.localhost')
      .send({
        razorpayOrderId: orderId,
        razorpayPaymentId: 'pay_test_12345',
        razorpaySignature: 'sig_test_valid',
      });

    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.data.school.slug).toBe('sunrise-academy');
    expect(verifyRes.body.data.admin.email).toBe('anita@sunrise.com');

    // Verify school in DB
    const school = await School.findOne({ slug: 'sunrise-academy' });
    expect(school).toBeDefined();
    expect(school.status).toBe('active');
    expect(school.planPriceAtPurchase).toBe(9999);

    // Verify admin User in DB (passwordless Gmail OTP onboarding)
    const admin = await User.findOne({ schoolId: school._id, role: 'school_admin' }).setOptions({ _skipTenantCheck: true });
    expect(admin).toBeDefined();
    expect(admin.email).toBe('anita@sunrise.com');
    expect(admin.mustChangePassword).toBe(false);

    // Verify payment record updated
    const payment = await SubscriptionPayment.findOne({ razorpayOrderId: orderId });
    expect(payment.status).toBe('captured');
    expect(payment.schoolId.toString()).toBe(school._id.toString());
  });
});

describe('Phase 3: Owner Razorpay Webhooks', () => {
  test('payment.captured webhook creates school idempotently', async () => {
    const plan = await createTestPlan({ basePrice: 15999, offerPrice: 9999 });

    // Create pending order
    const orderRes = await request
      .post('/api/v1/register/order')
      .set('Host', 'app.localhost')
      .send({
        schoolName: 'Greenwood High',
        slug: 'greenwood',
        adminName: 'Director Verma',
        adminEmail: 'verma@greenwood.com',
        adminMobile: '9876543212',
        planId: plan._id.toString(),
      });

    const orderId = orderRes.body.data.orderId;

    const webhookPayload = {
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: 'pay_webhook_999',
            order_id: orderId,
            amount: 999900, // in paise
            status: 'captured',
          },
        },
      },
    };

    const rawBody = JSON.stringify(webhookPayload);

    // First webhook call
    const res1 = await request
      .post('/api/v1/webhooks/razorpay/owner')
      .set('Host', 'localhost')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', 'valid_test_signature')
      .send(rawBody);

    expect(res1.status).toBe(200);

    const school = await School.findOne({ slug: 'greenwood' });
    expect(school).toBeDefined();
    expect(school.status).toBe('active');

    // Replayed webhook call (idempotent)
    const res2 = await request
      .post('/api/v1/webhooks/razorpay/owner')
      .set('Host', 'localhost')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', 'valid_test_signature')
      .send(rawBody);

    expect(res2.status).toBe(200);
    expect(res2.body.message).toContain('Already processed');

    // Confirm no duplicates
    const schools = await School.find({ slug: 'greenwood' });
    expect(schools.length).toBe(1);
  });

  test('amount mismatch in webhook marks payment failed', async () => {
    const plan = await createTestPlan({ basePrice: 10000 });

    const orderRes = await request
      .post('/api/v1/register/order')
      .set('Host', 'app.localhost')
      .send({
        schoolName: 'Mismatch School',
        slug: 'mismatch',
        adminName: 'Admin',
        adminEmail: 'admin@mismatch.com',
        adminMobile: '9876543213',
        planId: plan._id.toString(),
      });

    const orderId = orderRes.body.data.orderId;

    const webhookPayload = {
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: 'pay_mismatch',
            order_id: orderId,
            amount: 500000, // 5000 instead of 10000!
          },
        },
      },
    };

    const res = await request
      .post('/api/v1/webhooks/razorpay/owner')
      .set('Host', 'localhost')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', 'valid')
      .send(JSON.stringify(webhookPayload));

    expect(res.status).toBe(200);
    expect(res.body.message).toContain('Amount mismatch');

    const payment = await SubscriptionPayment.findOne({ razorpayOrderId: orderId });
    expect(payment.status).toBe('failed');
  });
});

describe('Phase 3: Subscription Renewal & Expiry', () => {
  test('school admin can renew subscription and extend expiry', async () => {
    const plan = await createTestPlan({ basePrice: 10000, durationDays: 365 });
    const currentEnd = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000); // 10 days left
    const school = await createTestSchool({
      slug: 'renew-school',
      planId: plan._id,
      status: 'active',
      subscriptionEndsAt: currentEnd,
    });

    let adminUser;
    await runWithTenant({ schoolId: school._id }, async () => {
      adminUser = await createTenantUser(school._id, {
        role: 'school_admin',
        loginId: 'admin@renew.com',
        email: 'admin@renew.com',
        passwordHash: await argon2.hash('AdminPass1'),
        mustChangePassword: false,
      });
    });

    // Login as school admin via OTP
    const loginRes = await loginAdminViaOtp(request, 'renew-school', 'admin@renew.com');

    const token = loginRes.body.data.accessToken;

    // Create renewal order
    const orderRes = await request
      .post('/api/v1/subscription/renew/order')
      .set('Host', 'renew-school.localhost')
      .set('Authorization', `Bearer ${token}`)
      .send({});

    expect(orderRes.status).toBe(200);
    const orderId = orderRes.body.data.orderId;

    // Verify renewal
    const verifyRes = await request
      .post('/api/v1/subscription/renew/verify')
      .set('Host', 'renew-school.localhost')
      .set('Authorization', `Bearer ${token}`)
      .send({
        razorpayOrderId: orderId,
        razorpayPaymentId: 'pay_renew_123',
        razorpaySignature: 'sig_valid',
      });

    expect(verifyRes.status).toBe(200);

    const updatedSchool = await School.findById(school._id);
    // Extends from currentEnd (10 days from now + 365 days)
    const expectedApprox = currentEnd.getTime() + 365 * 24 * 60 * 60 * 1000;
    expect(Math.abs(new Date(updatedSchool.subscriptionEndsAt).getTime() - expectedApprox)).toBeLessThan(5000);
  });

  test('renewing an expired school reactivates it from today', async () => {
    const plan = await createTestPlan({ basePrice: 10000, durationDays: 365 });
    const pastEnd = new Date(Date.now() - 5 * 24 * 60 * 60 * 1000); // expired 5 days ago
    const school = await createTestSchool({
      slug: 'expired-renew-school',
      planId: plan._id,
      status: 'expired',
      subscriptionEndsAt: pastEnd,
    });

    let adminUser;
    await runWithTenant({ schoolId: school._id }, async () => {
      adminUser = await createTenantUser(school._id, {
        role: 'school_admin',
        loginId: 'admin@expired-renew.com',
        email: 'admin@expired-renew.com',
        passwordHash: await argon2.hash('AdminPass1'),
        mustChangePassword: false,
      });
    });

    const loginRes = await loginAdminViaOtp(request, 'expired-renew-school', 'admin@expired-renew.com');

    const token = loginRes.body.data.accessToken;

    const orderRes = await request
      .post('/api/v1/subscription/renew/order')
      .set('Host', 'expired-renew-school.localhost')
      .set('Authorization', `Bearer ${token}`)
      .send({});

    await request
      .post('/api/v1/subscription/renew/verify')
      .set('Host', 'expired-renew-school.localhost')
      .set('Authorization', `Bearer ${token}`)
      .send({
        razorpayOrderId: orderRes.body.data.orderId,
        razorpayPaymentId: 'pay_renew_456',
        razorpaySignature: 'sig_valid',
      });

    const updated = await School.findById(school._id);
    expect(updated.status).toBe('active');
    // Extends from today (not from past date)
    expect(new Date(updated.subscriptionEndsAt).getTime()).toBeGreaterThan(Date.now() + 360 * 24 * 60 * 60 * 1000);
  });

  test('checkExpiredSubscriptions job flips active schools with past endsAt to expired', async () => {
    const school = await createTestSchool({
      slug: 'flip-to-expired',
      status: 'active',
      subscriptionEndsAt: new Date(Date.now() - 1000), // past
    });

    const count = await checkExpiredSubscriptions(env);
    expect(count).toBeGreaterThanOrEqual(1);

    const updated = await School.findById(school._id);
    expect(updated.status).toBe('expired');
  });

  test('cleanupStalePendingOrders removes orders older than 72 hours', async () => {
    const plan = await createTestPlan();
    // Stale order
    await SubscriptionPayment.create({
      planId: plan._id,
      amount: 9999,
      status: 'pending',
      createdAt: new Date(Date.now() - 80 * 60 * 60 * 1000), // 80 hrs ago
    });

    // Recent order
    await SubscriptionPayment.create({
      planId: plan._id,
      amount: 9999,
      status: 'pending',
      createdAt: new Date(),
    });

    const deleted = await cleanupStalePendingOrders();
    expect(deleted).toBe(1);

    const remaining = await SubscriptionPayment.find({ status: 'pending' });
    expect(remaining.length).toBe(1);
  });

  test('price change reflects in new purchases but past payments retain purchase price', async () => {
    const plan = await createTestPlan({ basePrice: 10000, offerPrice: null });

    // Purchase 1 at 10000
    const order1 = await request
      .post('/api/v1/register/order')
      .set('Host', 'app.localhost')
      .send({
        schoolName: 'Price School 1',
        slug: 'price-school-1',
        adminName: 'Admin 1',
        adminEmail: 'admin1@price.com',
        adminMobile: '9876543214',
        planId: plan._id.toString(),
      });

    await request
      .post('/api/v1/register/verify')
      .set('Host', 'app.localhost')
      .send({
        razorpayOrderId: order1.body.data.orderId,
        razorpayPaymentId: 'pay_p1',
        razorpaySignature: 'sig',
      });

    // Owner changes plan price to 14999
    plan.basePrice = 14999;
    await plan.save();

    // Purchase 2 at new price
    const order2 = await request
      .post('/api/v1/register/order')
      .set('Host', 'app.localhost')
      .send({
        schoolName: 'Price School 2',
        slug: 'price-school-2',
        adminName: 'Admin 2',
        adminEmail: 'admin2@price.com',
        adminMobile: '9876543215',
        planId: plan._id.toString(),
      });

    expect(order2.body.data.amount).toBe(14999);

    // Verify school 1 retained 10000
    const school1 = await School.findOne({ slug: 'price-school-1' });
    expect(school1.planPriceAtPurchase).toBe(10000);
  });
});

describe('Phase 3: PDF Invoice Generation', () => {
  test('generates valid PDF buffer with invoice details', async () => {
    const buffer = await generateSubscriptionInvoicePDF({
      invoiceNumber: 'INV-TEST-001',
      date: new Date(),
      schoolName: 'Test Grammar School',
      schoolSlug: 'testgrammar',
      adminName: 'Dr. Watson',
      adminEmail: 'watson@testgrammar.com',
      planName: 'Annual Plan',
      amount: 9999,
      paymentId: 'pay_test_invoice',
      appName: 'SchoolERP',
      parentCompany: 'Fluxian',
    });

    expect(buffer).toBeDefined();
    expect(buffer instanceof Buffer).toBe(true);
    expect(buffer.length).toBeGreaterThan(1000);
    // PDF magic bytes: %PDF-
    expect(buffer.subarray(0, 5).toString()).toBe('%PDF-');
  });

  test('school admin lists own subscription receipts, downloads PDF, and blocks cross-tenant/non-admin access', async () => {
    const plan = await createTestPlan({ basePrice: 9999, offerPrice: null });
    const schoolA = await createTestSchool({ slug: 'receipt-school-a', planId: plan._id, status: 'active' });
    const schoolB = await createTestSchool({ slug: 'receipt-school-b', planId: plan._id, status: 'active' });

    await runWithTenant({ schoolId: schoolA._id }, async () => {
      await createTenantUser(schoolA._id, {
        role: 'school_admin',
        loginId: 'admin@receipt-a.com',
        email: 'admin@receipt-a.com',
        passwordHash: await argon2.hash('Pass1234!'),
        mustChangePassword: false,
      });
      await createTenantUser(schoolA._id, {
        role: 'teacher',
        loginId: '9999888877',
        passwordHash: await argon2.hash('Teacher1234!'),
        mustChangePassword: false,
      });
    });

    await runWithTenant({ schoolId: schoolB._id }, async () => {
      await createTenantUser(schoolB._id, {
        role: 'school_admin',
        loginId: 'admin@receipt-b.com',
        email: 'admin@receipt-b.com',
        passwordHash: await argon2.hash('Pass1234!'),
        mustChangePassword: false,
      });
    });

    const paymentA = await SubscriptionPayment.create({
      schoolId: schoolA._id,
      planId: plan._id,
      type: 'new',
      amount: 9999,
      currency: 'INR',
      razorpayOrderId: 'order_rec_a',
      razorpayPaymentId: 'pay_rec_a',
      status: 'captured',
      verifiedAt: new Date(),
    });

    const loginA = await loginAdminViaOtp(request, 'receipt-school-a', 'admin@receipt-a.com');
    const tokenA = loginA.body.data.accessToken;

    const listRes = await request
      .get('/api/v1/subscription/payments')
      .set('Host', 'receipt-school-a.localhost')
      .set('Authorization', `Bearer ${tokenA}`);

    expect(listRes.status).toBe(200);
    expect(listRes.body.data.payments).toHaveLength(1);
    expect(listRes.body.data.totalPaid).toBe(9999);
    expect(listRes.body.data.issuer.parentCompany).toBe(env.APP_PARENT_COMPANY);

    const pdfRes = await request
      .get(`/api/v1/subscription/invoice/${paymentA._id}`)
      .set('Host', 'receipt-school-a.localhost')
      .set('Authorization', `Bearer ${tokenA}`);

    expect(pdfRes.status).toBe(200);
    expect(pdfRes.headers['content-type']).toContain('application/pdf');
    expect(pdfRes.body.subarray(0, 5).toString()).toBe('%PDF-');

    // Cross-tenant isolation: School B admin cannot download School A's invoice
    const loginB = await loginAdminViaOtp(request, 'receipt-school-b', 'admin@receipt-b.com');
    const crossRes = await request
      .get(`/api/v1/subscription/invoice/${paymentA._id}`)
      .set('Host', 'receipt-school-b.localhost')
      .set('Authorization', `Bearer ${loginB.body.data.accessToken}`);
    expect(crossRes.status).toBe(404);

    // RBAC: Teacher on School A cannot view subscription receipts
    const teacherLogin = await request
      .post('/api/v1/auth/login')
      .set('Host', 'receipt-school-a.localhost')
      .send({ loginId: '9999888877', password: 'Teacher1234!', role: 'teacher' });

    const teacherSubRes = await request
      .get('/api/v1/subscription/payments')
      .set('Host', 'receipt-school-a.localhost')
      .set('Authorization', `Bearer ${teacherLogin.body.data.accessToken}`);
    expect(teacherSubRes.status).toBe(403);
  });
});
