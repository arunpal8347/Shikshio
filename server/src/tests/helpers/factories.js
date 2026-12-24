import mongoose from 'mongoose';
import argon2 from 'argon2';
import School from '../../models/School.js';
import User from '../../models/User.js';
import SuperAdmin from '../../models/SuperAdmin.js';
import Plan from '../../models/Plan.js';
import RefreshToken from '../../models/RefreshToken.js';
import { hashToken } from '../../utils/crypto.js';
import { runWithTenant } from '../../utils/asyncLocalStorage.js';

/**
 * Test factory helpers.
 */

export async function createTestSchool(overrides = {}) {
  const defaults = {
    name: 'Test School',
    slug: `test-school-${Date.now()}`,
    status: 'active',
    adminEmail: 'admin@testschool.com',
    adminName: 'Test Admin',
    adminMobile: '9876543210',
    address: '123 Test St',
    city: 'Test City',
    state: 'Test State',
    pincode: '123456',
    subscriptionStartsAt: new Date(),
    subscriptionEndsAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
  };

  return School.create({ ...defaults, ...overrides });
}

export async function createTestUser(schoolId, overrides = {}) {
  const defaults = {
    schoolId,
    role: 'student',
    loginId: `user-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
    name: 'Test User',
    passwordHash: await argon2.hash('TestPass1'),
    mustChangePassword: false,
    status: 'active',
    tokenVersion: 0,
  };

  return User.create({ ...defaults, ...overrides });
}

export async function createTestSuperAdmin(overrides = {}) {
  const defaults = {
    email: `superadmin-${Date.now()}@test.com`,
    passwordHash: await argon2.hash('SuperPass123'),
    tokenVersion: 0,
  };

  return SuperAdmin.create({ ...defaults, ...overrides });
}

export async function createTestPlan(overrides = {}) {
  const defaults = {
    name: `Test Plan ${Date.now()}`,
    basePrice: 15999,
    offerPrice: 9999,
    offerLabel: 'Early Bird',
    durationDays: 365,
    isActive: true,
    currency: 'INR',
    features: ['Feature 1', 'Feature 2'],
  };

  return Plan.create({ ...defaults, ...overrides });
}

/**
 * Create a user inside tenant context.
 */
export async function createTenantUser(schoolId, overrides = {}) {
  return runWithTenant({ schoolId }, async () => {
    return createTestUser(schoolId, overrides);
  });
}

/**
 * Get test env config.
 */
export function getTestEnv() {
  return {
    APP_NAME: 'TestERP',
    APP_PARENT_COMPANY: 'TestCo',
    APP_PARENT_URL: 'https://test.co',
    APP_SUPPORT_EMAIL: 'support@test.co',
    ROOT_DOMAIN: 'localhost',
    APP_ADMIN_SUBDOMAIN: 'admin',
    APP_REGISTER_SUBDOMAIN: 'app',
    API_SUBDOMAIN_MODE: 'same',
    FRONTEND_PROTOCOL: 'http',
    NODE_ENV: 'test',
    PORT: 0,
    MONGO_URI: 'mongodb://localhost:27017/test',
    REDIS_URL: 'redis://localhost:6379',
    JWT_ACCESS_SECRET: 'a'.repeat(64),
    JWT_REFRESH_SECRET: 'b'.repeat(64),
    JWT_ACCESS_EXPIRES: '15m',
    JWT_REFRESH_EXPIRES: '7d',
    ENCRYPTION_KEY: 'c'.repeat(64),
    DEFAULT_PASSWORD_VALID_DAYS: 30,
    MAX_LOGIN_ATTEMPTS: 5,
    LOGIN_LOCK_MINUTES: 15,
    OWNER_RAZORPAY_KEY_ID: 'rzp_test_key',
    OWNER_RAZORPAY_KEY_SECRET: 'rzp_test_secret',
    OWNER_RAZORPAY_WEBHOOK_SECRET: 'rzp_test_webhook_secret',
    SUPERADMIN_EMAIL: 'admin@test.com',
    SUPERADMIN_PASSWORD: 'SuperPass123',
    SMTP_HOST: 'smtp.test.com',
    SMTP_PORT: 587,
    SMTP_USER: 'smtp@test.com',
    SMTP_PASS: 'smtppass',
    EMAIL_FROM: 'noreply@test.com',
    CLOUDINARY_CLOUD_NAME: '',
    CLOUDINARY_API_KEY: '',
    CLOUDINARY_API_SECRET: '',
    isProduction: false,
    isTest: true,
    isDevelopment: false,
    SUPER_ADMIN_API_PREFIX: 'super-admin',
    RESERVED_SUBDOMAINS: new Set(['admin', 'app', 'www', 'api', 'mail']),
    buildSchoolUrl: (slug) => `http://${slug}.localhost`,
    adminUrl: 'http://admin.localhost',
    registerUrl: 'http://app.localhost',
  };
}
