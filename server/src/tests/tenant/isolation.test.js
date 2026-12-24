import { describe, test, expect, beforeAll, afterAll, afterEach } from '@jest/globals';
import { connectTestDB, closeTestDB, clearTestDB } from '../helpers/testDb.js';
import { createTestSchool, createTenantUser } from '../helpers/factories.js';
import { runWithTenant, getTenantContext } from '../../utils/asyncLocalStorage.js';
import User from '../../models/User.js';
import argon2 from 'argon2';

beforeAll(async () => {
  await connectTestDB();
});

afterEach(async () => {
  await clearTestDB();
});

afterAll(async () => {
  await closeTestDB();
});

describe('Tenant Plugin — Isolation', () => {
  test('query without tenant context throws', async () => {
    // Clear any existing context by running outside of runWithTenant
    await expect(User.find({})).rejects.toThrow('Tenant context required');
  });

  test('find only returns documents for the current tenant', async () => {
    const schoolA = await createTestSchool({ slug: 'school-a' });
    const schoolB = await createTestSchool({ slug: 'school-b' });

    // Create users in school A
    await runWithTenant({ schoolId: schoolA._id }, async () => {
      await User.create({
        schoolId: schoolA._id,
        role: 'student',
        loginId: 'student-a1',
        name: 'Student A1',
        passwordHash: await argon2.hash('pass'),
      });
      await User.create({
        schoolId: schoolA._id,
        role: 'student',
        loginId: 'student-a2',
        name: 'Student A2',
        passwordHash: await argon2.hash('pass'),
      });
    });

    // Create user in school B
    await runWithTenant({ schoolId: schoolB._id }, async () => {
      await User.create({
        schoolId: schoolB._id,
        role: 'student',
        loginId: 'student-b1',
        name: 'Student B1',
        passwordHash: await argon2.hash('pass'),
      });
    });

    // Query from school A context — should only see school A users
    await runWithTenant({ schoolId: schoolA._id }, async () => {
      const users = await User.find({});
      expect(users.length).toBe(2);
      users.forEach((u) => {
        expect(u.schoolId.toString()).toBe(schoolA._id.toString());
      });
    });

    // Query from school B context — should only see school B users
    await runWithTenant({ schoolId: schoolB._id }, async () => {
      const users = await User.find({});
      expect(users.length).toBe(1);
      expect(users[0].loginId).toBe('student-b1');
    });
  });

  test('cannot change schoolId on update', async () => {
    const schoolA = await createTestSchool({ slug: 'school-a' });
    const schoolB = await createTestSchool({ slug: 'school-b' });

    let userId;
    await runWithTenant({ schoolId: schoolA._id }, async () => {
      const user = await User.create({
        schoolId: schoolA._id,
        role: 'student',
        loginId: 'student-1',
        name: 'Student',
        passwordHash: await argon2.hash('pass'),
      });
      userId = user._id;
    });

    // Try to change schoolId
    await runWithTenant({ schoolId: schoolA._id }, async () => {
      await expect(
        User.findOneAndUpdate(
          { _id: userId },
          { $set: { schoolId: schoolB._id } }
        )
      ).rejects.toThrow('Cannot modify schoolId');
    });
  });

  test('auto-inject schoolId on create when in tenant context', async () => {
    const school = await createTestSchool({ slug: 'auto-school' });

    await runWithTenant({ schoolId: school._id }, async () => {
      const user = await User.create({
        role: 'student',
        loginId: 'auto-student',
        name: 'Auto Student',
        passwordHash: await argon2.hash('pass'),
      });

      expect(user.schoolId.toString()).toBe(school._id.toString());
    });
  });

  test('countDocuments respects tenant', async () => {
    const schoolA = await createTestSchool({ slug: 'count-a' });
    const schoolB = await createTestSchool({ slug: 'count-b' });

    await runWithTenant({ schoolId: schoolA._id }, async () => {
      await User.create({
        schoolId: schoolA._id,
        role: 'student',
        loginId: 's1',
        name: 'S1',
        passwordHash: await argon2.hash('p'),
      });
      await User.create({
        schoolId: schoolA._id,
        role: 'student',
        loginId: 's2',
        name: 'S2',
        passwordHash: await argon2.hash('p'),
      });
    });

    await runWithTenant({ schoolId: schoolB._id }, async () => {
      await User.create({
        schoolId: schoolB._id,
        role: 'student',
        loginId: 's3',
        name: 'S3',
        passwordHash: await argon2.hash('p'),
      });
    });

    await runWithTenant({ schoolId: schoolA._id }, async () => {
      const count = await User.countDocuments({});
      expect(count).toBe(2);
    });

    await runWithTenant({ schoolId: schoolB._id }, async () => {
      const count = await User.countDocuments({});
      expect(count).toBe(1);
    });
  });
});
