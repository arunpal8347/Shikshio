import mongoose from 'mongoose';
import tenantPlugin from '../plugins/tenantPlugin.js';

const studentFeeAccountSchema = new mongoose.Schema(
  {
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true, index: true },
    totalDue: { type: Number, default: 0, min: 0 },
    totalPaid: { type: Number, default: 0, min: 0 },
    totalDiscount: { type: Number, default: 0, min: 0 },
    totalLateFee: { type: Number, default: 0, min: 0 },
    balance: { type: Number, default: 0 }, // balance = (totalDue + totalLateFee) - (totalPaid + totalDiscount)
    carryForwardDues: { type: Number, default: 0, min: 0 },
    lastPaymentDate: { type: Date },
  },
  { timestamps: true }
);

studentFeeAccountSchema.index({ schoolId: 1, studentId: 1 }, { unique: true });
studentFeeAccountSchema.index({ schoolId: 1, balance: 1 });

studentFeeAccountSchema.plugin(tenantPlugin);

const StudentFeeAccount = mongoose.model('StudentFeeAccount', studentFeeAccountSchema);
export default StudentFeeAccount;
