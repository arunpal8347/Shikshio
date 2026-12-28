import ExcelJS from 'exceljs';
import argon2 from 'argon2';
import Class from '../models/Class.js';
import Section from '../models/Section.js';
import Student from '../models/Student.js';
import Teacher from '../models/Teacher.js';
import Parent from '../models/Parent.js';
import ParentStudentLink from '../models/ParentStudentLink.js';
import User from '../models/User.js';
import BulkImportJob from '../models/BulkImportJob.js';
import { generateStudentPassword, generateTeacherPassword, generateParentPassword } from './defaultPassword.js';
import { sanitizeFormula } from '../utils/csvSanitizer.js';
import logger from '../config/logger.js';

export class BulkUploadService {
  constructor(env) {
    this.env = env;
  }

  /**
   * Generate an Excel template for student upload.
   */
  async generateStudentTemplate() {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Students');

    sheet.columns = [
      { header: 'Admission No*', key: 'admissionNo', width: 18 },
      { header: 'Full Name*', key: 'name', width: 25 },
      { header: 'Date of Birth* (DD-MM-YYYY)', key: 'dob', width: 25 },
      { header: 'Gender (male/female/other)', key: 'gender', width: 20 },
      { header: 'Class Name*', key: 'className', width: 18 },
      { header: 'Section Name*', key: 'sectionName', width: 18 },
      { header: 'Roll No', key: 'rollNo', width: 12 },
      { header: 'Mobile Number*', key: 'mobile', width: 18 },
      { header: 'Address', key: 'address', width: 30 },
      { header: 'Parent Name*', key: 'parentName', width: 25 },
      { header: 'Parent Mobile*', key: 'parentMobile', width: 18 },
      { header: 'Parent Relation', key: 'parentRelation', width: 18 },
    ];

    // Add sample row
    sheet.addRow({
      admissionNo: 'ADM2026001',
      name: 'Rahul Sharma',
      dob: '15-08-2012',
      gender: 'male',
      className: 'Class 10',
      sectionName: 'A',
      rollNo: '1',
      mobile: '9876543210',
      address: '123 Main Street',
      parentName: 'Rajesh Sharma',
      parentMobile: '9876543210',
      parentRelation: 'Father',
    });

    return workbook.xlsx.writeBuffer();
  }

  /**
   * Generate an Excel template for teacher upload.
   */
  async generateTeacherTemplate() {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Teachers');

    sheet.columns = [
      { header: 'Employee ID', key: 'employeeId', width: 18 },
      { header: 'Full Name*', key: 'name', width: 25 },
      { header: 'Date of Birth* (DD-MM-YYYY)', key: 'dob', width: 25 },
      { header: 'Gender (male/female/other)', key: 'gender', width: 20 },
      { header: 'Mobile Number*', key: 'mobile', width: 18 },
      { header: 'Email', key: 'email', width: 25 },
      { header: 'Qualification', key: 'qualification', width: 20 },
    ];

    sheet.addRow({
      employeeId: 'EMP001',
      name: 'Priya Sharma',
      dob: '15-06-1985',
      gender: 'female',
      mobile: '9876543211',
      email: 'priya@school.com',
      qualification: 'M.Sc., B.Ed.',
    });

    return workbook.xlsx.writeBuffer();
  }

  /**
   * Parse a date string in DD-MM-YYYY or YYYY-MM-DD or Excel date format.
   */
  parseDate(val) {
    if (!val) return null;
    if (val instanceof Date) return isNaN(val.getTime()) ? null : val;

    const str = String(val).trim();
    // Try DD-MM-YYYY
    const ddmmyyyy = str.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
    if (ddmmyyyy) {
      const day = parseInt(ddmmyyyy[1], 10);
      const month = parseInt(ddmmyyyy[2], 10) - 1;
      const year = parseInt(ddmmyyyy[3], 10);
      const date = new Date(year, month, day);
      return isNaN(date.getTime()) ? null : date;
    }

    // Try standard ISO
    const date = new Date(str);
    return isNaN(date.getTime()) ? null : date;
  }

  /**
   * Parse and validate student rows from a buffer.
   */
  async parseStudentBuffer(buffer) {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer);
    const sheet = workbook.worksheets[0];

    const rows = [];
    sheet.eachRow((row, rowNumber) => {
      if (rowNumber === 1) return; // skip header
      const values = row.values;
      rows.push({
        rowNumber,
        admissionNo: String(values[1] || '').trim(),
        name: String(values[2] || '').trim(),
        dobRaw: values[3],
        gender: String(values[4] || 'male').trim().toLowerCase(),
        className: String(values[5] || '').trim(),
        sectionName: String(values[6] || '').trim(),
        rollNo: String(values[7] || '').trim(),
        mobile: String(values[8] || '').trim(),
        address: String(values[9] || '').trim(),
        parentName: String(values[10] || '').trim(),
        parentMobile: String(values[11] || '').trim(),
        parentRelation: String(values[12] || 'Father').trim(),
      });
    });

    return rows;
  }

  /**
   * Process student bulk upload with pre-validation, duplicate checks,
   * account creation, and error reporting.
   */
  async importStudents({ buffer, schoolId, createdById }) {
    const rawRows = await this.parseStudentBuffer(buffer);

    if (rawRows.length === 0) {
      throw new Error('The uploaded file contains no data rows');
    }
    if (rawRows.length > 2000) {
      throw new Error('Maximum row limit is 2000 per import');
    }

    // Preload classes and sections for this school
    const classes = await Class.find({});
    const classMap = new Map(classes.map((c) => [c.name.toLowerCase(), c._id]));

    const sections = await Section.find({});
    const sectionMap = new Map(sections.map((s) => [`${s.classId.toString()}_${s.name.toLowerCase()}`, s._id]));

    const validRows = [];
    const errors = [];
    const fileAdmissionNos = new Set();
    const defaultExpiry = new Date(
      Date.now() + (this.env.DEFAULT_PASSWORD_VALID_DAYS || 30) * 24 * 60 * 60 * 1000
    );

    // Validate each row
    for (const r of rawRows) {
      const rowErrors = [];

      if (!r.admissionNo) rowErrors.push('Admission number is required');
      if (!r.name) rowErrors.push('Student name is required');
      if (!r.mobile || !/^\d{10}$/.test(r.mobile)) rowErrors.push('Student mobile must be 10 digits');
      if (!r.parentName) rowErrors.push('Parent name is required');
      if (!r.parentMobile || !/^\d{10}$/.test(r.parentMobile)) rowErrors.push('Parent mobile must be 10 digits');

      const dob = this.parseDate(r.dobRaw);
      if (!dob) rowErrors.push('Invalid date of birth (use DD-MM-YYYY)');

      // Class existence
      const classId = classMap.get(r.className.toLowerCase());
      if (!classId) {
        rowErrors.push(`Class "${r.className}" not found in school setup`);
      }

      // Section existence
      let sectionId = null;
      if (classId) {
        sectionId = sectionMap.get(`${classId.toString()}_${r.sectionName.toLowerCase()}`);
        if (!sectionId) {
          rowErrors.push(`Section "${r.sectionName}" not found in ${r.className}`);
        }
      }

      // Duplicate within file
      if (fileAdmissionNos.has(r.admissionNo)) {
        rowErrors.push(`Duplicate admission number "${r.admissionNo}" in file`);
      } else if (r.admissionNo) {
        fileAdmissionNos.add(r.admissionNo);
      }

      if (rowErrors.length > 0) {
        errors.push({
          row: r.rowNumber,
          data: r,
          message: rowErrors.join('; '),
        });
      } else {
        validRows.push({ ...r, dob, classId, sectionId });
      }
    }

    // Check DB duplicates for valid rows
    if (validRows.length > 0) {
      const adms = validRows.map((v) => v.admissionNo);
      const existingStudents = await Student.find({ admissionNo: { $in: adms } });
      const existingAdms = new Set(existingStudents.map((s) => s.admissionNo));

      for (let i = validRows.length - 1; i >= 0; i--) {
        const v = validRows[i];
        if (existingAdms.has(v.admissionNo)) {
          errors.push({
            row: v.rowNumber,
            data: v,
            message: `Admission number "${v.admissionNo}" already exists in database`,
          });
          validRows.splice(i, 1);
        }
      }
    }

    // Import valid rows
    const importedCredentials = [];

    for (const r of validRows) {
      // Sibling / duplicate student loginId handling
      const existingUsers = await User.find({
        role: 'student',
        loginId: new RegExp(`^${r.mobile}(-[0-9]+)?$`),
      }).setOptions({ _skipTenantCheck: true });

      let assignedLoginId = r.mobile;
      if (existingUsers.length > 0) {
        const suffixes = existingUsers
          .map((u) => {
            const match = u.loginId.match(/-(\d+)$/);
            return match ? parseInt(match[1]) : 1;
          })
          .filter((n) => !isNaN(n));
        const maxSuffix = Math.max(1, ...suffixes);
        assignedLoginId = `${r.mobile}-${maxSuffix + 1}`;
      }

      // Default password: FIRSTNAME + DDMMYYYY
      const defaultPassword = generateStudentPassword(r.name, r.dob);
      const passwordHash = await argon2.hash(defaultPassword);

      const studentUser = await User.create({
        role: 'student',
        loginId: assignedLoginId,
        name: r.name,
        mobile: r.mobile,
        passwordHash,
        mustChangePassword: true,
        defaultPasswordExpiresAt: defaultExpiry,
        status: 'active',
        tokenVersion: 0,
        createdBy: createdById,
      });

      // Parent creation or reuse
      let parent = await Parent.findOne({ mobile: r.parentMobile });
      if (!parent) {
        const parentDefaultPassword = generateParentPassword(r.parentName, r.name);
        const parentPasswordHash = await argon2.hash(parentDefaultPassword);

        const parentUser = await User.create({
          role: 'parent',
          loginId: r.parentMobile,
          name: r.parentName,
          mobile: r.parentMobile,
          passwordHash: parentPasswordHash,
          mustChangePassword: true,
          defaultPasswordExpiresAt: defaultExpiry,
          status: 'active',
          tokenVersion: 0,
          createdBy: createdById,
        });

        parent = await Parent.create({
          userId: parentUser._id,
          name: r.parentName,
          mobile: r.parentMobile,
          createdBy: createdById,
        });

        parentUser.parentId = parent._id;
        await parentUser.save();
      }

      const student = await Student.create({
        userId: studentUser._id,
        admissionNo: r.admissionNo,
        name: r.name,
        dob: r.dob,
        gender: r.gender,
        classId: r.classId,
        sectionId: r.sectionId,
        rollNo: r.rollNo,
        mobile: r.mobile,
        address: r.address,
        parentId: parent._id,
        parentName: r.parentName,
        parentMobile: r.parentMobile,
        parentRelation: r.parentRelation,
        status: 'active',
        createdBy: createdById,
      });

      studentUser.studentId = student._id;
      await studentUser.save();

      await ParentStudentLink.create({
        parentId: parent._id,
        studentId: student._id,
        relationship: r.parentRelation,
      });

      importedCredentials.push({
        admissionNo: sanitizeFormula(r.admissionNo),
        name: sanitizeFormula(r.name),
        loginId: sanitizeFormula(assignedLoginId),
        passwordRule: 'FIRSTNAME + DDMMYYYY',
      });
    }

    // Save BulkImportJob
    const job = await BulkImportJob.create({
      type: 'students',
      status: errors.length === 0 ? 'completed' : (validRows.length > 0 ? 'completed' : 'failed'),
      totalRows: rawRows.length,
      successCount: validRows.length,
      errorCount: errors.length,
      errors: errors.map((e) => ({ row: e.row, message: e.message })),
      summary: `${validRows.length} created, ${errors.length} errors`,
      createdBy: createdById,
    });

    return {
      jobId: job._id,
      totalRows: rawRows.length,
      successCount: validRows.length,
      errorCount: errors.length,
      errors,
      credentials: importedCredentials,
    };
  }

  /**
   * Generate credentials sheet for download after bulk import.
   */
  async generateCredentialsSheet(credentials) {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Credentials');

    sheet.columns = [
      { header: 'Admission No', key: 'admissionNo', width: 18 },
      { header: 'Student Name', key: 'name', width: 25 },
      { header: 'Login ID', key: 'loginId', width: 20 },
      { header: 'Default Password Rule', key: 'passwordRule', width: 35 },
    ];

    for (const cred of credentials) {
      sheet.addRow(cred);
    }

    return workbook.xlsx.writeBuffer();
  }
}
