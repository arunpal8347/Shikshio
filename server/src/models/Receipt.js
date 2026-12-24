import mongoose from 'mongoose';
import tenantPlugin from '../plugins/tenantPlugin.js';

const receiptSchema = new mongoose.Schema(
  {
    receiptNo: { type: String, required: true, trim: true }, // e.g. "RCP-2024-0001"
    sequence: { type: Number, required: true },
    paymentId: { type: mongoose.Schema.Types.ObjectId, ref: 'FeePayment', required: true, index: true },
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true, index: true },
    studentName: { type: String, required: true },
    admissionNo: { type: String, required: true },
    className: { type: String, default: '' },
    sectionName: { type: String, default: '' },
    amount: { type: Number, required: true, min: 0 },
    mode: { type: String, required: true },
    itemizedAllocations: [
      {
        feeHeadName: { type: String, required: true },
        amount: { type: Number, required: true },
      },
    ],
    discountAmount: { type: Number, default: 0 },
    lateFeeAmount: { type: Number, default: 0 },
    date: { type: Date, default: Date.now },
    reference: { type: String, default: '' },
    generatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

receiptSchema.index({ schoolId: 1, receiptNo: 1 }, { unique: true });
receiptSchema.index({ schoolId: 1, sequence: 1 });
receiptSchema.index({ schoolId: 1, studentId: 1, createdAt: -1 });

receiptSchema.plugin(tenantPlugin);

const Receipt = mongoose.model('Receipt', receiptSchema);
export default Receipt;
