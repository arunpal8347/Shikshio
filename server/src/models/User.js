import mongoose from 'mongoose';
import argon2 from 'argon2';
import tenantPlugin from '../plugins/tenantPlugin.js';

const userSchema = new mongoose.Schema(
  {
    role: {
      type: String,
      required: true,
      enum: ['school_admin', 'accountant', 'teacher', 'student', 'parent'],
      index: true,
    },
    loginId: {
      type: String,
      required: true,
      trim: true,
    },
    email: {
      type: String,
      lowercase: true,
      trim: true,
      sparse: true,
    },
    name: { type: String, required: true, trim: true },
    mobile: { type: String, trim: true },

    passwordHash: { type: String, required: true },
    mustChangePassword: { type: Boolean, default: true },
    defaultPasswordExpiresAt: { type: Date },

    status: {
      type: String,
      enum: ['active', 'inactive'],
      default: 'active',
      index: true,
    },
    tokenVersion: { type: Number, default: 0 },

    // Lockout
    loginAttempts: { type: Number, default: 0 },
    lockUntil: { type: Date, default: null },

    lastLoginAt: { type: Date },

    // Profile links
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', sparse: true },
    teacherId: { type: mongoose.Schema.Types.ObjectId, ref: 'Teacher', sparse: true },
    parentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Parent', sparse: true },

    // Password reset (for school admin email reset)
    passwordResetToken: { type: String, default: null },
    passwordResetExpires: { type: Date, default: null },

    // 6-digit Gmail OTP for passwordless School Admin login
    otpHash: { type: String, default: null },
    otpExpiresAt: { type: Date, default: null },
    otpAttempts: { type: Number, default: 0 },
    otpLastSentAt: { type: Date, default: null },
    otpResendCount: { type: Number, default: 0 },
    otpResendWindowStart: { type: Date, default: null },

    createdBy: { type: mongoose.Schema.Types.ObjectId },
    updatedBy: { type: mongoose.Schema.Types.ObjectId },
  },
  {
    timestamps: true,
  }
);

// Compound unique index: (schoolId, role, loginId) unique
// Note: schoolId index is already added by tenantPlugin; compound indexes here use schoolId as prefix
userSchema.index({ schoolId: 1, role: 1, loginId: 1 }, { unique: true });
userSchema.index({ schoolId: 1, email: 1, role: 1 }, { sparse: true });
userSchema.index({ schoolId: 1, mustChangePassword: 1, lastLoginAt: 1 });

userSchema.methods.verifyPassword = async function (password) {
  return argon2.verify(this.passwordHash, password);
};

userSchema.methods.isLocked = function () {
  return this.lockUntil && this.lockUntil > new Date();
};

userSchema.methods.isDefaultPasswordExpired = function () {
  return (
    this.mustChangePassword &&
    this.defaultPasswordExpiresAt &&
    new Date() > this.defaultPasswordExpiresAt
  );
};

// Apply tenant plugin
// Note: { role: 1, loginId: 1 } is NOT in compoundIndexes because it's
// already declared above as unique. tenantPlugin would create a non-unique duplicate.
userSchema.plugin(tenantPlugin, {
  compoundIndexes: [
    { role: 1, status: 1 },
  ],
});

const User = mongoose.model('User', userSchema);
export default User;
