import { describe, test, expect, beforeAll, afterAll, beforeEach, afterEach } from '@jest/globals';
import supertest from 'supertest';
import { connectTestDB, closeTestDB, clearTestDB } from '../helpers/testDb.js';
import { createTestSchool, createTestPlan, createTenantUser, getTestEnv } from '../helpers/factories.js';
import { loginAdminViaOtp } from '../helpers/otpAuthHelper.js';
import { createApp } from '../../app.js';
import { resetAllRateLimiters } from '../../middleware/rateLimiter.js';
import { runWithTenant } from '../../utils/asyncLocalStorage.js';
import argon2 from 'argon2';

let app, request;
const env = getTestEnv();

beforeAll(async () => {
  await connectTestDB();
});

beforeEach(() => {
  process.env.FORCE_RATE_LIMIT = 'true';
  resetAllRateLimiters();
  app = createApp(env);
  request = supertest(app);
});

afterEach(async () => {
  delete process.env.FORCE_RATE_LIMIT;
  resetAllRateLimiters();
  await clearTestDB();
});

afterAll(async () => {
  await closeTestDB();
});

describe('Security — Production Rate Limiting Enforcement', () => {
  test('loginLimiter enforces 20 req / 15m and returns RateLimit headers + 429', async () => {
    await createTestSchool({ slug: 'rl-school', status: 'active' });

    for (let i = 0; i < 20; i++) {
      const res = await request
        .post('/api/v1/auth/login')
        .set('Host', 'rl-school.localhost')
        .send({ loginId: '9999999999', password: 'WrongPassword1', role: 'student' });

      expect(res.status).toBe(401);
      expect(res.headers['ratelimit-limit']).toBe('20');
    }

    // 21st request must be rate-limited
    const blocked = await request
      .post('/api/v1/auth/login')
      .set('Host', 'rl-school.localhost')
      .send({ loginId: '9999999999', password: 'WrongPassword1', role: 'student' });

    expect(blocked.status).toBe(429);
    expect(blocked.body.success).toBe(false);
    expect(blocked.body.message).toContain('Too many login attempts');
  });

  test('registerLimiter enforces 30 req / 15m on public slug check', async () => {
    for (let i = 0; i < 30; i++) {
      const res = await request
        .post('/api/v1/register/check-slug')
        .set('Host', 'app.localhost')
        .send({ slug: `school-check-${i}` });
      expect(res.status).toBe(200);
    }

    const blocked = await request
      .post('/api/v1/register/check-slug')
      .set('Host', 'app.localhost')
      .send({ slug: 'school-check-31' });

    expect(blocked.status).toBe(429);
    expect(blocked.body.message).toContain('Too many registration requests');
  });

  test('paymentOrderLimiter enforces 20 req / 15m on registration order creation', async () => {
    const plan = await createTestPlan({ basePrice: 9999 });

    for (let i = 0; i < 20; i++) {
      const res = await request
        .post('/api/v1/register/order')
        .set('Host', 'app.localhost')
        .send({
          schoolName: `School ${i}`,
          slug: `rl-order-${i}`,
          adminName: 'Admin User',
          adminEmail: `admin${i}@test.com`,
          adminMobile: '9876543210',
          planId: plan._id.toString(),
        });
      expect(res.status).toBe(200);
    }

    const blocked = await request
      .post('/api/v1/register/order')
      .set('Host', 'app.localhost')
      .send({
        schoolName: 'School 21',
        slug: 'rl-order-21',
        adminName: 'Admin User',
        adminEmail: 'admin21@test.com',
        adminMobile: '9876543210',
        planId: plan._id.toString(),
      });

    expect(blocked.status).toBe(429);
    expect(blocked.body.message).toContain('Too many payment requests');
  });

  test('passwordChangeLimiter enforces 10 req / 15m on password change', async () => {
    const school = await createTestSchool({ slug: 'rl-pwd', status: 'active' });
    await runWithTenant({ schoolId: school._id }, async () => {
      await createTenantUser(school._id, {
        role: 'student',
        loginId: '9876500010',
        name: 'Student One',
        passwordHash: await argon2.hash('Pass1234'),
        mustChangePassword: false,
      });
    });

    const loginRes = await request
      .post('/api/v1/auth/login')
      .set('Host', 'rl-pwd.localhost')
      .send({ loginId: '9876500010', password: 'Pass1234', role: 'student' });

    const token = loginRes.body.data.accessToken;

    for (let i = 0; i < 10; i++) {
      const res = await request
        .post('/api/v1/auth/change-password')
        .set('Host', 'rl-pwd.localhost')
        .set('Authorization', `Bearer ${token}`)
        .send({ oldPassword: 'WrongPassword', newPassword: 'NewPass123' });
      expect(res.status).toBe(400);
    }

    const blocked = await request
      .post('/api/v1/auth/change-password')
      .set('Host', 'rl-pwd.localhost')
      .set('Authorization', `Bearer ${token}`)
      .send({ oldPassword: 'WrongPassword', newPassword: 'NewPass123' });

    expect(blocked.status).toBe(429);
  });

  test('refreshLimiter enforces 60 req / 15m on token refresh', async () => {
    const school = await createTestSchool({ slug: 'rl-ref', status: 'active' });

    for (let i = 0; i < 60; i++) {
      const res = await request
        .post('/api/v1/auth/refresh')
        .set('Host', 'rl-ref.localhost')
        .send({ refreshToken: 'invalid-token' });
      expect(res.status).toBe(401);
    }

    const blocked = await request
      .post('/api/v1/auth/refresh')
      .set('Host', 'rl-ref.localhost')
      .send({ refreshToken: 'invalid-token' });

    expect(blocked.status).toBe(429);
  });

  test('bulkUploadLimiter enforces 10 req / 1hr on bulk student upload', async () => {
    const school = await createTestSchool({ slug: 'rl-bulk', status: 'active' });
    await runWithTenant({ schoolId: school._id }, async () => {
      await createTenantUser(school._id, {
        role: 'school_admin',
        loginId: 'admin@rlbulk.com',
        email: 'admin@rlbulk.com',
        name: 'Admin Bulk',
        passwordHash: await argon2.hash('Pass1234'),
        mustChangePassword: false,
      });
    });

    const loginRes = await loginAdminViaOtp(request, 'rl-bulk', 'admin@rlbulk.com');
    const token = loginRes.body.data.accessToken;

    for (let i = 0; i < 10; i++) {
      const res = await request
        .post('/api/v1/bulk-upload/students')
        .set('Host', 'rl-bulk.localhost')
        .set('Authorization', `Bearer ${token}`);
      expect(res.status).toBe(400); // Missing file, hits limiter
    }

    const blocked = await request
      .post('/api/v1/bulk-upload/students')
      .set('Host', 'rl-bulk.localhost')
      .set('Authorization', `Bearer ${token}`);

    expect(blocked.status).toBe(429);
    expect(blocked.body.message).toContain('Too many bulk upload attempts');
  });

  test('webhookLimiter enforces 100 req / 1m on webhook endpoint', async () => {
    for (let i = 0; i < 100; i++) {
      const res = await request
        .post('/api/v1/webhooks/razorpay/owner')
        .set('Host', 'localhost')
        .set('Content-Type', 'application/json')
        .send(JSON.stringify({ event: 'ping' }));
      expect(res.status).not.toBe(429);
    }

    const blocked = await request
      .post('/api/v1/webhooks/razorpay/owner')
      .set('Host', 'localhost')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ event: 'ping' }));

    expect(blocked.status).toBe(429);
    expect(blocked.body.message).toContain('Too many webhook calls');
  });
});
