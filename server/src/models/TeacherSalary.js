import mongoose from 'mongoose';
import tenantPlugin from '../plugins/tenantPlugin.js';

const teacherSalarySchema = new mongoose.Schema(
  {
    teacherId: { type: mongoose.Schema.Types.ObjectId, ref: 'Teacher', required: true, index: true },
    month: { type: Number, required: true, min: 1, max: 12 },
    year: { type: Number, required: true, min: 2000, max: 2100 },
    baseAmount: { type: Number, required: true, min: 0 },
    bonus: { type: Number, default: 0, min: 0 },
    deductions: { type: Number, default: 0, min: 0 },
    netAmount: { type: Number, required: true, min: 0 },
    status: { type: String, enum: ['pending', 'paid'], default: 'paid', index: true },
    mode: { type: String, enum: ['bank_transfer', 'cash', 'cheque', 'upi', 'other'], default: 'bank_transfer' },
    reference: { type: String, default: '', trim: true },
    remarks: { type: String, default: '', trim: true },
    paidAt: { type: Date, default: null },
    markedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

teacherSalarySchema.index({ schoolId: 1, teacherId: 1, year: 1, month: 1 }, { unique: true });

teacherSalarySchema.plugin(tenantPlugin, {
  compoundIndexes: [
    { year: -1, month: -1, status: 1 },
  ],
});

const TeacherSalary = mongoose.model('TeacherSalary', teacherSalarySchema);
export default TeacherSalary;
