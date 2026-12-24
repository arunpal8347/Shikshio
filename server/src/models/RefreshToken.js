import mongoose from 'mongoose';

const refreshTokenSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      index: true,
    },
    tokenHash: {
      type: String,
      required: true,
      unique: true,
    },
    schoolId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'School',
      default: null,
    },
    // 'school' for school users, 'super_admin' for the owner
    audience: {
      type: String,
      required: true,
      enum: ['school', 'super_admin'],
      default: 'school',
    },
    expiresAt: {
      type: Date,
      required: true,
      index: { expireAfterSeconds: 0 }, // TTL index — auto-cleanup
    },
    replacedByHash: { type: String, default: null },
    revokedAt: { type: Date, default: null },
    userAgent: { type: String, default: '' },
    ip: { type: String, default: '' },
  },
  { timestamps: true }
);

refreshTokenSchema.index({ userId: 1, audience: 1 });
refreshTokenSchema.index({ schoolId: 1 });

// RefreshToken is NOT tenant-scoped (needs to query across contexts)
const RefreshToken = mongoose.model('RefreshToken', refreshTokenSchema);
export default RefreshToken;
