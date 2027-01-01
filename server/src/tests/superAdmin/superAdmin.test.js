import { describe, test, expect, beforeAll, afterAll, afterEach } from '@jest/globals';
import supertest from 'supertest';
import { connectTestDB, closeTestDB, clearTestDB } from '../helpers/testDb.js';
import { createTestSchool, createTestSuperAdmin, createTestPlan, getTestEnv } from '../helpers/factories.js';
import { loginSuperAdminViaOtp } from '../helpers/otpAuthHelper.js';
import School from '../../models/School.js';
import { createApp } from '../../app.js';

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

async function loginSuperAdmin() {
  const admin = await createTestSuperAdmin({ email: 'owner@test.com' });
  const res = await loginSuperAdminViaOtp(request, 'owner@test.com');
  return { token: res.body.data.accessToken, admin };
}

describe('Super Admin — Plans CRUD', () => {
  test('create a plan', async () => {
    const { token } = await loginSuperAdmin();

    const res = await request
      .post('/api/v1/super-admin/plans')
      .set('Host', 'admin.localhost')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Premium Plan',
        basePrice: 25000,
        offerPrice: 19999,
        offerLabel: 'Launch Offer',
        durationDays: 365,
        features: ['Unlimited students', 'Priority support'],
      });

    expect(res.status).toBe(201);
    expect(res.body.data.name).toBe('Premium Plan');
    expect(res.body.data.basePrice).toBe(25000);
  });

  test('list plans', async () => {
    const { token } = await loginSuperAdmin();
    await createTestPlan({ name: 'Plan A' });
    await createTestPlan({ name: 'Plan B' });

    const res = await request
      .get('/api/v1/super-admin/plans')
      .set('Host', 'admin.localhost')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data.length).toBe(2);
  });

  test('update plan price', async () => {
    const { token } = await loginSuperAdmin();
    const plan = await createTestPlan({ name: 'Editable Plan', basePrice: 10000 });

    const res = await request
      .put(`/api/v1/super-admin/plans/${plan._id}`)
      .set('Host', 'admin.localhost')
      .set('Authorization', `Bearer ${token}`)
      .send({ basePrice: 12000, offerPrice: null });

    expect(res.status).toBe(200);
    expect(res.body.data.basePrice).toBe(12000);
  });

  test('reject plan creation without auth', async () => {
    const res = await request
      .post('/api/v1/super-admin/plans')
      .set('Host', 'admin.localhost')
      .send({ name: 'Fail Plan', basePrice: 100 });

    expect(res.status).toBe(401);
  });
});

describe('Super Admin — School Management', () => {
  test('list schools with pagination', async () => {
    const { token } = await loginSuperAdmin();
    await createTestSchool({ slug: 'school-one', name: 'School One' });
    await createTestSchool({ slug: 'school-two', name: 'School Two' });

    const res = await request
      .get('/api/v1/super-admin/schools')
      .set('Host', 'admin.localhost')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data.length).toBe(2);
    expect(res.body.pagination.total).toBe(2);
  });

  test('search schools by name', async () => {
    const { token } = await loginSuperAdmin();
    await createTestSchool({ slug: 'delhi-public', name: 'Delhi Public School' });
    await createTestSchool({ slug: 'mumbai-int', name: 'Mumbai International School' });

    const res = await request
      .get('/api/v1/super-admin/schools?search=Delhi')
      .set('Host', 'admin.localhost')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data.length).toBe(1);
    expect(res.body.data[0].name).toBe('Delhi Public School');
  });

  test('filter schools by status', async () => {
    const { token } = await loginSuperAdmin();
    await createTestSchool({ slug: 'active-school', status: 'active' });
    await createTestSchool({ slug: 'paused-school', status: 'paused' });

    const res = await request
      .get('/api/v1/super-admin/schools?status=paused')
      .set('Host', 'admin.localhost')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data.length).toBe(1);
    expect(res.body.data[0].slug).toBe('paused-school');
  });

  test('get school detail with stats', async () => {
    const { token } = await loginSuperAdmin();
    const school = await createTestSchool({ slug: 'detail-school' });

    const res = await request
      .get(`/api/v1/super-admin/schools/${school._id}`)
      .set('Host', 'admin.localhost')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data.school.slug).toBe('detail-school');
    expect(res.body.data.stats).toBeDefined();
    expect(res.body.data.stats.studentCount).toBeDefined();
  });
});

describe('Super Admin — Pause/Resume/Suspend', () => {
  test('pause a school', async () => {
    const { token } = await loginSuperAdmin();
    const school = await createTestSchool({ slug: 'pause-me', status: 'active' });

    const res = await request
      .post(`/api/v1/super-admin/schools/${school._id}/pause`)
      .set('Host', 'admin.localhost')
      .set('Authorization', `Bearer ${token}`)
      .send({ reason: 'Non-payment' });

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('paused');
  });

  test('resume a paused school', async () => {
    const { token } = await loginSuperAdmin();
    const school = await createTestSchool({ slug: 'resume-me', status: 'paused' });

    const res = await request
      .post(`/api/v1/super-admin/schools/${school._id}/resume`)
      .set('Host', 'admin.localhost')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('active');
  });

  test('suspend a school', async () => {
    const { token } = await loginSuperAdmin();
    const school = await createTestSchool({ slug: 'suspend-me', status: 'active' });

    const res = await request
      .post(`/api/v1/super-admin/schools/${school._id}/suspend`)
      .set('Host', 'admin.localhost')
      .set('Authorization', `Bearer ${token}`)
      .send({ reason: 'Terms violation' });

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('suspended');
  });

  test('resume a suspended school', async () => {
    const { token } = await loginSuperAdmin();
    const school = await createTestSchool({ slug: 'unsuspend-me', status: 'suspended' });

    const res = await request
      .post(`/api/v1/super-admin/schools/${school._id}/resume`)
      .set('Host', 'admin.localhost')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('active');
  });

  test('cannot pause an already paused school', async () => {
    const { token } = await loginSuperAdmin();
    const school = await createTestSchool({ slug: 'already-paused', status: 'paused' });

    const res = await request
      .post(`/api/v1/super-admin/schools/${school._id}/pause`)
      .set('Host', 'admin.localhost')
      .set('Authorization', `Bearer ${token}`)
      .send({ reason: 'Double pause' });

    expect(res.status).toBe(400);
  });

  test('pause requires reason', async () => {
    const { token } = await loginSuperAdmin();
    const school = await createTestSchool({ slug: 'no-reason', status: 'active' });

    const res = await request
      .post(`/api/v1/super-admin/schools/${school._id}/pause`)
      .set('Host', 'admin.localhost')
      .set('Authorization', `Bearer ${token}`)
      .send({});

    expect(res.status).toBe(400);
  });
});

describe('Super Admin — Subscription Extension & Custom Price', () => {
  test('extend subscription', async () => {
    const { token } = await loginSuperAdmin();
    const endDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    const school = await createTestSchool({
      slug: 'extend-me',
      status: 'active',
      subscriptionEndsAt: endDate,
    });

    const res = await request
      .post(`/api/v1/super-admin/schools/${school._id}/extend`)
      .set('Host', 'admin.localhost')
      .set('Authorization', `Bearer ${token}`)
      .send({ days: 90, reason: 'Loyalty extension' });

    expect(res.status).toBe(200);
    const newEnd = new Date(res.body.data.subscriptionEndsAt);
    expect(newEnd.getTime()).toBeGreaterThan(endDate.getTime());
  });

  test('extend expired school reactivates it', async () => {
    const { token } = await loginSuperAdmin();
    const school = await createTestSchool({
      slug: 'expired-extend',
      status: 'expired',
      subscriptionEndsAt: new Date(Date.now() - 86400000),
    });

    const res = await request
      .post(`/api/v1/super-admin/schools/${school._id}/extend`)
      .set('Host', 'admin.localhost')
      .set('Authorization', `Bearer ${token}`)
      .send({ days: 365, reason: 'Free extension' });

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('active');
  });

  test('set custom price', async () => {
    const { token } = await loginSuperAdmin();
    const school = await createTestSchool({ slug: 'custom-price-school' });

    const res = await request
      .post(`/api/v1/super-admin/schools/${school._id}/custom-price`)
      .set('Host', 'admin.localhost')
      .set('Authorization', `Bearer ${token}`)
      .send({ price: 4999, reason: 'Early supporter discount' });

    expect(res.status).toBe(200);
    expect(res.body.data.customPrice).toBe(4999);
  });

  test('record manual payment', async () => {
    const { token } = await loginSuperAdmin();
    const plan = await createTestPlan();
    const school = await createTestSchool({
      slug: 'manual-pay',
      planId: plan._id,
      status: 'expired',
      subscriptionEndsAt: new Date(Date.now() - 86400000),
    });

    const res = await request
      .post(`/api/v1/super-admin/schools/${school._id}/manual-payment`)
      .set('Host', 'admin.localhost')
      .set('Authorization', `Bearer ${token}`)
      .send({
        amount: 9999,
        reference: 'UPI-REF-123456',
        reason: 'Offline UPI payment',
        durationDays: 365,
      });

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('active');
    expect(res.body.data.payment.status).toBe('manual');
  });
});

describe('Super Admin — Dashboard', () => {
  test('get dashboard stats', async () => {
    const { token } = await loginSuperAdmin();
    await createTestSchool({ slug: 'dash-active', status: 'active' });
    await createTestSchool({ slug: 'dash-paused', status: 'paused' });

    const res = await request
      .get('/api/v1/super-admin/dashboard')
      .set('Host', 'admin.localhost')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data.schools.total).toBe(2);
    expect(res.body.data.schools.active).toBe(1);
    expect(res.body.data.schools.paused).toBe(1);
    expect(res.body.data.revenue).toBeDefined();
  });
});

describe('Super Admin — Audit Logs', () => {
  test('list audit logs after actions', async () => {
    const { token } = await loginSuperAdmin();
    const school = await createTestSchool({ slug: 'audit-school', name: 'Audit School', status: 'active' });

    // Perform an action that creates an audit log
    await request
      .post(`/api/v1/super-admin/schools/${school._id}/pause`)
      .set('Host', 'admin.localhost')
      .set('Authorization', `Bearer ${token}`)
      .send({ reason: 'Testing audit' });

    const res = await request
      .get('/api/v1/super-admin/audit-logs')
      .set('Host', 'admin.localhost')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data.length).toBeGreaterThan(0);

    const pauseLog = res.body.data.find((l) => l.action === 'school_paused');
    expect(pauseLog).toBeDefined();
    expect(pauseLog.targetName).toBe('Audit School');
  });

  test('global platform email settings defaults and per-school overrides', async () => {
    const { token } = await loginSuperAdmin();
    const school = await createTestSchool({ name: 'Notify Test School', slug: 'notify-sch' });

    // 1. Default global settings: absentEmailEnabled is false, essential emails true
    const getRes = await request
      .get('/api/v1/super-admin/settings')
      .set('Host', 'admin.localhost')
      .set('Authorization', `Bearer ${token}`);
    expect(getRes.status).toBe(200);
    expect(getRes.body.data.absentEmailEnabled).toBe(false);
    expect(getRes.body.data.feeReceiptEmailEnabled).toBe(true);
    expect(getRes.body.data.subscriptionEmailEnabled).toBe(true);
    expect(getRes.body.data.authEmailEnabled).toBe(true);

    // 2. Super Admin updates global settings and syncs across all schools
    const putRes = await request
      .put('/api/v1/super-admin/settings')
      .set('Host', 'admin.localhost')
      .set('Authorization', `Bearer ${token}`)
      .send({
        absentEmailEnabled: true,
        feeReceiptEmailEnabled: false,
        applyToAllSchools: true,
      });
    expect(putRes.status).toBe(200);
    expect(putRes.body.data.settings.absentEmailEnabled).toBe(true);
    expect(putRes.body.data.settings.feeReceiptEmailEnabled).toBe(false);

    const updatedSchool = await School.findById(school._id);
    expect(updatedSchool.absentNotificationsEnabled).toBe(true);
    expect(updatedSchool.feeReceiptEmailEnabled).toBe(false);

    // 3. Per-school notification override
    const schRes = await request
      .put(`/api/v1/super-admin/schools/${school._id}/notifications`)
      .set('Host', 'admin.localhost')
      .set('Authorization', `Bearer ${token}`)
      .send({
        absentNotificationsEnabled: false,
        feeReceiptEmailEnabled: true,
      });
    expect(schRes.status).toBe(200);
    expect(schRes.body.data.absentNotificationsEnabled).toBe(false);
    expect(schRes.body.data.feeReceiptEmailEnabled).toBe(true);
  });

  test('remote school support: profile edit, razorpay configure/toggle/test (secrets masked), and unlock users', async () => {
    const { token } = await loginSuperAdmin();
    const school = await createTestSchool({ name: 'Support Academy', slug: 'support-acad' });

    // Edit profile
    const profRes = await request
      .put(`/api/v1/super-admin/schools/${school._id}/profile`)
      .set('Host', 'admin.localhost')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Support Academy Pro', city: 'Lucknow', attendanceLockDays: 14 });
    expect(profRes.status).toBe(200);
    expect(profRes.body.data.name).toBe('Support Academy Pro');
    expect(profRes.body.data.attendanceLockDays).toBe(14);

    // Configure school Razorpay from Super Admin
    const rzpPut = await request
      .put(`/api/v1/super-admin/schools/${school._id}/razorpay`)
      .set('Host', 'admin.localhost')
      .set('Authorization', `Bearer ${token}`)
      .send({
        keyId: 'rzp_test_SAHelp1234',
        keySecret: 'super_secret_val',
        webhookSecret: 'whsec_help_val',
        mode: 'test',
        isEnabled: true,
      });
    expect(rzpPut.status).toBe(200);
    expect(rzpPut.body.data.isConfigured).toBe(true);
    expect(rzpPut.body.data.maskedKeyId).not.toContain('SAHelp');

    // Toggle online fee payment OFF
    const togRes = await request
      .patch(`/api/v1/super-admin/schools/${school._id}/razorpay/toggle`)
      .set('Host', 'admin.localhost')
      .set('Authorization', `Bearer ${token}`)
      .send({ enabled: false });
    expect(togRes.status).toBe(200);
    expect(togRes.body.data.isEnabled).toBe(false);

    // Test connection
    const testRes = await request
      .post(`/api/v1/super-admin/schools/${school._id}/razorpay/test`)
      .set('Host', 'admin.localhost')
      .set('Authorization', `Bearer ${token}`);
    expect(testRes.status).toBe(200);

    // Verify GET school diagnostics hides raw secrets
    const detailRes = await request
      .get(`/api/v1/super-admin/schools/${school._id}`)
      .set('Host', 'admin.localhost')
      .set('Authorization', `Bearer ${token}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.data.razorpaySettings.isConfigured).toBe(true);
    expect(detailRes.body.data.razorpaySettings.isEnabled).toBe(false);
    expect(JSON.stringify(detailRes.body.data)).not.toContain('super_secret_val');
    expect(JSON.stringify(detailRes.body.data)).not.toContain('whsec_help_val');

    // Unlock users / reset sessions
    const unlockRes = await request
      .post(`/api/v1/super-admin/schools/${school._id}/unlock-users`)
      .set('Host', 'admin.localhost')
      .set('Authorization', `Bearer ${token}`)
      .send({ forceLogoutAll: true });
    expect(unlockRes.status).toBe(200);
  });
});
