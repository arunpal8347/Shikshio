import argon2 from 'argon2';
import env from '../config/env.js';
import { connectDB, disconnectDB } from '../config/db.js';
import { runWithTenant } from '../utils/asyncLocalStorage.js';
import School from '../models/School.js';
import Plan from '../models/Plan.js';
import User from '../models/User.js';
import AcademicYear from '../models/AcademicYear.js';
import Class from '../models/Class.js';
import Section from '../models/Section.js';
import Subject from '../models/Subject.js';
import Teacher from '../models/Teacher.js';
import Student from '../models/Student.js';
import Parent from '../models/Parent.js';
import ParentStudentLink from '../models/ParentStudentLink.js';
import FeeHead from '../models/FeeHead.js';
import FeeStructure from '../models/FeeStructure.js';
import StudentFeeAccount from '../models/StudentFeeAccount.js';
import Notice from '../models/Notice.js';
import Timetable from '../models/Timetable.js';
import logger from '../config/logger.js';

async function seedDemoSchool() {
  if (env.isProduction) {
    console.error('Demo school seed is disabled in production.');
    process.exit(1);
  }

  await connectDB(env.MONGO_URI);

  const slug = 'greenwood';
  const existing = await School.findOne({ slug });
  if (existing) {
    logger.info({ slug }, 'Demo school "greenwood" already exists, skipping');
    await disconnectDB();
    return;
  }

  const plan = await Plan.findOne({ isActive: true });
  const now = new Date();
  const oneYearLater = new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000);

  const school = await School.create({
    name: 'Greenwood International School',
    slug,
    address: '12 Knowledge Park, Sector 62',
    city: 'Noida',
    state: 'Uttar Pradesh',
    pincode: '201301',
    phone: '9876500000',
    email: 'info@greenwood.edu',
    adminName: 'Dr. Meera Nair',
    adminEmail: 'admin@greenwood.edu',
    adminMobile: '9876500000',
    status: 'active',
    planId: plan?._id,
    planPriceAtPurchase: plan ? plan.getEffectivePrice() : 9999,
    subscriptionStartsAt: now,
    subscriptionEndsAt: oneYearLater,
  });

  await runWithTenant({ schoolId: school._id, school }, async () => {
    const passHash = await argon2.hash('Demo@1234');

    // 1. School Admin
    const adminUser = await User.create({
      role: 'school_admin',
      loginId: 'admin@greenwood.edu',
      email: 'admin@greenwood.edu',
      name: 'Dr. Meera Nair',
      mobile: '9876500000',
      passwordHash: passHash,
      mustChangePassword: false,
      status: 'active',
    });

    // 2. Accountant
    await User.create({
      role: 'accountant',
      loginId: 'accounts@greenwood.edu',
      email: 'accounts@greenwood.edu',
      name: 'Vikram Joshi',
      mobile: '9876500009',
      passwordHash: passHash,
      mustChangePassword: false,
      status: 'active',
    });

    // 3. Academics
    const year = await AcademicYear.create({
      name: '2026-2027',
      startDate: new Date('2026-04-01'),
      endDate: new Date('2027-03-31'),
      isCurrent: true,
      createdBy: adminUser._id,
    });

    const cls = await Class.create({
      name: 'Grade 10',
      order: 10,
      academicYearId: year._id,
      createdBy: adminUser._id,
    });

    const sec = await Section.create({
      name: 'A',
      classId: cls._id,
      roomNo: '101',
      createdBy: adminUser._id,
    });

    const math = await Subject.create({
      name: 'Mathematics',
      code: 'MATH10',
      classId: cls._id,
      createdBy: adminUser._id,
    });

    // 4. Teacher
    const teacherUser = await User.create({
      role: 'teacher',
      loginId: '9876500001',
      name: 'Ramesh Sharma',
      mobile: '9876500001',
      email: 'ramesh@greenwood.edu',
      passwordHash: passHash,
      mustChangePassword: false,
      status: 'active',
    });

    const teacher = await Teacher.create({
      userId: teacherUser._id,
      name: 'Ramesh Sharma',
      dob: new Date('1985-06-12'),
      gender: 'male',
      mobile: '9876500001',
      email: 'ramesh@greenwood.edu',
      employeeId: 'TCH-001',
      subjects: [math._id],
      classes: [cls._id],
      sections: [sec._id],
      createdBy: adminUser._id,
    });
    teacherUser.teacherId = teacher._id;
    await teacherUser.save();

    // 5. Student + Parent
    const studentUser = await User.create({
      role: 'student',
      loginId: '9876500002',
      name: 'Rahul Sharma',
      mobile: '9876500002',
      passwordHash: passHash,
      mustChangePassword: false,
      status: 'active',
    });

    const parentUser = await User.create({
      role: 'parent',
      loginId: '9876500003',
      name: 'Rajesh Sharma',
      mobile: '9876500003',
      passwordHash: passHash,
      mustChangePassword: false,
      status: 'active',
    });

    const parent = await Parent.create({
      userId: parentUser._id,
      name: 'Rajesh Sharma',
      mobile: '9876500003',
      email: 'rajesh.parent@example.com',
    });
    parentUser.parentId = parent._id;
    await parentUser.save();

    const student = await Student.create({
      userId: studentUser._id,
      admissionNo: 'GW-2026-001',
      name: 'Rahul Sharma',
      dob: new Date('2012-08-15'),
      gender: 'male',
      classId: cls._id,
      sectionId: sec._id,
      rollNo: '1',
      mobile: '9876500002',
      parentId: parent._id,
      createdBy: adminUser._id,
    });
    studentUser.studentId = student._id;
    await studentUser.save();

    await ParentStudentLink.create({
      parentId: parent._id,
      studentId: student._id,
      relationship: 'Father',
      isPrimary: true,
    });

    // 6. Fees
    const tuitionHead = await FeeHead.create({
      name: 'Tuition Fee',
      type: 'tuition',
      createdBy: adminUser._id,
    });

    await FeeStructure.create({
      classId: cls._id,
      feeHeadId: tuitionHead._id,
      amount: 12000,
      term: 'quarterly',
      dueDate: new Date(now.getTime() + 15 * 86400000),
      createdBy: adminUser._id,
    });

    await StudentFeeAccount.create({
      studentId: student._id,
      totalDue: 12000,
      totalPaid: 0,
      balance: 12000,
    });

    // 7. Notice & Timetable
    await Notice.create({
      title: 'Welcome to Academic Session 2026-27',
      content: 'Classes begin Monday at 8:30 AM. Please check your class timetable.',
      targetRoles: ['all'],
      priority: 'normal',
      createdBy: adminUser._id,
    });

    const days = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
    for (const dayOfWeek of days) {
      await Timetable.create({
        classId: cls._id,
        sectionId: sec._id,
        subjectId: math._id,
        teacherId: teacher._id,
        dayOfWeek,
        startTime: '09:00',
        endTime: '09:45',
        roomNo: '101',
      });
    }
  });

  logger.info('Demo school "greenwood" seeded successfully');
  await disconnectDB();
}

seedDemoSchool().catch((err) => {
  console.error('Demo seed failed:', err);
  process.exit(1);
});
