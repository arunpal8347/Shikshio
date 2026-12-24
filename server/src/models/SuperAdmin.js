import mongoose from 'mongoose';
import argon2 from 'argon2';

const superAdminSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    passwordHash: { type: String, default: '' },
    tokenVersion: { type: Number, default: 0 },
    lastLoginAt: { type: Date },
    loginAttempts: { type: Number, default: 0 },
    lockUntil: { type: Date, default: null },
    otpHash: { type: String, default: null },
    otpExpiresAt: { type: Date, default: null },
    otpAttempts: { type: Number, default: 0 },
    otpLastSentAt: { type: Date, default: null },
    otpResendCount: { type: Number, default: 0 },
    otpResendWindowStart: { type: Date, default: null },
  },
  { timestamps: true }
);

superAdminSchema.methods.verifyPassword = async function (password) {
  return argon2.verify(this.passwordHash, password);
};

superAdminSchema.methods.isLocked = function () {
  return this.lockUntil && this.lockUntil > new Date();
};

// SuperAdmin is NOT tenant-scoped
const SuperAdmin = mongoose.model('SuperAdmin', superAdminSchema);
export default SuperAdmin;
