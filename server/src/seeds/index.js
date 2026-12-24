import mongoose from 'mongoose';
import argon2 from 'argon2';
import SuperAdmin from '../models/SuperAdmin.js';
import Plan from '../models/Plan.js';
import logger from '../config/logger.js';

/**
 * Seed the super admin account.
 */
export async function seedSuperAdmin(email, password) {
  const existing = await SuperAdmin.findOne({ email: email.toLowerCase() });
  if (existing) {
    logger.info('Super admin already exists, skipping seed');
    return existing;
  }

  const passwordHash = await argon2.hash(password);
  const admin = await SuperAdmin.create({
    email: email.toLowerCase(),
    passwordHash,
  });

  logger.info({ email: admin.email }, 'Super admin seeded');
  return admin;
}

/**
 * Seed the default plan.
 */
export async function seedDefaultPlan() {
  const existing = await Plan.findOne({ name: 'Annual Plan' });
  if (existing) {
    logger.info('Default plan already exists, skipping seed');
    return existing;
  }

  const plan = await Plan.create({
    name: 'Annual Plan',
    basePrice: 15999,
    offerPrice: 9999,
    offerLabel: 'Early Bird',
    offerEndsAt: null, // No expiry set initially — owner can set from panel
    durationDays: 365,
    isActive: true,
    features: [
      'Unlimited students',
      'Unlimited teachers',
      'Online fee collection',
      'Attendance management',
      'Exam & report cards',
      'SMS & email notifications',
      'Mobile app access',
      'Dedicated school subdomain',
    ],
    currency: 'INR',
  });

  logger.info({ planId: plan._id, name: plan.name }, 'Default plan seeded');
  return plan;
}

/**
 * Run all seeds.
 */
export async function runSeeds(env) {
  await seedSuperAdmin(env.SUPERADMIN_EMAIL, env.SUPERADMIN_PASSWORD);
  await seedDefaultPlan();
  logger.info('All seeds completed');
}

// Standalone CLI execution
import { fileURLToPath } from 'url';
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  (async () => {
    try {
      const { default: env } = await import('../config/env.js');
      const { connectDB } = await import('../config/db.js');
      await connectDB(env.MONGO_URI);
      await runSeeds(env);
      process.exit(0);
    } catch (err) {
      console.error('Seed script error:', err);
      process.exit(1);
    }
  })();
}

