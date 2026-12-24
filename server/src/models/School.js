import mongoose from 'mongoose';

const schoolSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    address: { type: String, trim: true },
    city: { type: String, trim: true },
    state: { type: String, trim: true },
    pincode: { type: String, trim: true },
    gstNumber: { type: String, trim: true, default: '' },
    phone: { type: String, trim: true },
    email: { type: String, trim: true, lowercase: true },
    logo: { type: String, default: '' },
    logoPublicId: { type: String, default: '' },
    logoUpdateCount: { type: Number, default: 0 },
    logoLocked: { type: Boolean, default: false },
    website: { type: String, default: '' },

    // Subscription
    status: {
      type: String,
      enum: ['pending_payment', 'active', 'paused', 'expired', 'suspended'],
      default: 'pending_payment',
      index: true,
    },
    planId: { type: mongoose.Schema.Types.ObjectId, ref: 'Plan' },
    planPriceAtPurchase: { type: Number },
    subscriptionStartsAt: { type: Date },
    subscriptionEndsAt: { type: Date, index: true },

    pausedAt: { type: Date },
    pauseReason: { type: String, default: '' },
    suspendedAt: { type: Date },
    suspendReason: { type: String, default: '' },

    // Custom pricing
    customPrice: { type: Number, default: null },
    customPriceReason: { type: String, default: '' },

    // Registration info
    adminName: { type: String, trim: true },
    adminEmail: { type: String, trim: true, lowercase: true },
    adminMobile: { type: String, trim: true },

    // Counters
    lastReceiptSeq: { type: Number, default: 0 },

    // Settings
    attendanceLockDays: { type: Number, default: 7 },
    absentNotificationsEnabled: { type: Boolean, default: false },
    feeReceiptEmailEnabled: { type: Boolean, default: true },
    feeReminderEnabled: { type: Boolean, default: true },

    createdBy: { type: mongoose.Schema.Types.ObjectId },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// Indexes
schoolSchema.index({ status: 1, subscriptionEndsAt: 1 });

// NOTE: School is NOT tenant-scoped (it IS the tenant)
const School = mongoose.model('School', schoolSchema);
export default School;
