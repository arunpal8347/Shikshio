import mongoose from 'mongoose';
import tenantPlugin from '../plugins/tenantPlugin.js';

const noticeSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    content: { type: String, required: true, trim: true },
    targetRoles: [
      {
        type: String,
        enum: ['school_admin', 'accountant', 'teacher', 'student', 'parent', 'all'],
        default: 'all',
      },
    ],
    targetClasses: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Class' }],
    priority: {
      type: String,
      enum: ['low', 'normal', 'high', 'urgent'],
      default: 'normal',
    },
    publishedAt: { type: Date, default: Date.now },
    expiresAt: { type: Date },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

noticeSchema.index({ schoolId: 1, targetRoles: 1, publishedAt: -1 });

noticeSchema.plugin(tenantPlugin, {
  compoundIndexes: [
    { publishedAt: -1 },
  ],
});

const Notice = mongoose.model('Notice', noticeSchema);
export default Notice;
