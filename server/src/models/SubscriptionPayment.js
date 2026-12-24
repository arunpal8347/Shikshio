import mongoose from 'mongoose';

const subscriptionPaymentSchema = new mongoose.Schema(
  {
    schoolId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'School',
      index: true,
    },
    planId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Plan',
      required: false,
    },
    type: {
      type: String,
      enum: ['new', 'renewal', 'manual', 'extension'],
      required: true,
      default: 'new',
    },
    amount: { type: Number, required: true, min: 0 },
    currency: { type: String, default: 'INR' },

    // Razorpay
    razorpayOrderId: { type: String, unique: true, sparse: true },
    razorpayPaymentId: { type: String, unique: true, sparse: true },
    razorpaySignature: { type: String },

    status: {
      type: String,
      enum: ['pending', 'processing', 'captured', 'failed', 'manual'],
      default: 'pending',
      index: true,
    },

    // For manual payments by super admin
    manualReference: { type: String, default: '' },
    manualReason: { type: String, default: '' },

    // Registration data (before school is created)
    registrationData: { type: mongoose.Schema.Types.Mixed },

    invoiceUrl: { type: String, default: '' },

    createdBy: { type: mongoose.Schema.Types.ObjectId },
    verifiedAt: { type: Date },
  },
  { timestamps: true }
);

subscriptionPaymentSchema.index({ schoolId: 1, createdAt: -1 });
subscriptionPaymentSchema.index({ status: 1, createdAt: -1 });

// NOT tenant-scoped (queried by super admin across all schools)
const SubscriptionPayment = mongoose.model('SubscriptionPayment', subscriptionPaymentSchema);
export default SubscriptionPayment;
