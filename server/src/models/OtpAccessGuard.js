import mongoose from 'mongoose';

const otpAccessGuardSchema = new mongoose.Schema(
  {
    scope: {
      type: String,
      enum: ['school_admin', 'super_admin'],
      required: true,
    },
    key: {
      type: String,
      required: true,
      trim: true,
    },
    failCount: {
      type: Number,
      default: 0,
    },
    blockedUntil: {
      type: Date,
      default: null,
    },
    expiresAt: {
      type: Date,
      default: () => new Date(Date.now() + 24 * 60 * 60 * 1000),
    },
  },
  { timestamps: true }
);

otpAccessGuardSchema.index({ scope: 1, key: 1 }, { unique: true });
otpAccessGuardSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const OtpAccessGuard = mongoose.model('OtpAccessGuard', otpAccessGuardSchema);
export default OtpAccessGuard;
