import mongoose from 'mongoose';
import tenantPlugin from '../plugins/tenantPlugin.js';

const feePaymentSchema = new mongoose.Schema(
  {
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true, index: true },
    amount: { type: Number, required: true, min: 0 },
    mode: {
      type: String,
      enum: ['online', 'cash', 'cheque', 'upi', 'bank_transfer', 'other'],
      required: true,
    },
    status: {
      type: String,
      enum: ['pending', 'processing', 'captured', 'failed', 'refunded'],
      default: 'pending',
      index: true,
    },
    // Online payment details (School's Razorpay)
    razorpayOrderId: { type: String },
    razorpayPaymentId: { type: String },
    razorpaySignature: { type: String },

    // Offline payment details
    offlineReference: { type: String, default: '', trim: true },
    offlineNotes: { type: String, default: '', trim: true },

    receiptId: { type: mongoose.Schema.Types.ObjectId, ref: 'Receipt' },
    receiptNo: { type: String, default: '' },

    itemizedAllocations: [
      {
        feeHeadId: { type: mongoose.Schema.Types.ObjectId, ref: 'FeeHead' },
        feeHeadName: { type: String, default: '' },
        amount: { type: Number, required: true },
      },
    ],

    paidByRole: { type: String, default: 'parent' },
    collectedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    verifiedAt: { type: Date },
  },
  { timestamps: true }
);

feePaymentSchema.index({ schoolId: 1, studentId: 1, status: 1 });
feePaymentSchema.index({ razorpayOrderId: 1 }, { unique: true, sparse: true });
feePaymentSchema.index({ razorpayPaymentId: 1 }, { unique: true, sparse: true });
feePaymentSchema.index({ schoolId: 1, createdAt: -1 });

feePaymentSchema.plugin(tenantPlugin, {
  compoundIndexes: [
    { mode: 1, status: 1 },
  ],
});

const FeePayment = mongoose.model('FeePayment', feePaymentSchema);
export default FeePayment;
