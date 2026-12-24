import mongoose from 'mongoose';
import tenantPlugin from '../plugins/tenantPlugin.js';

const auditLogSchema = new mongoose.Schema(
  {
    action: { type: String, required: true, index: true },
    category: {
      type: String,
      enum: ['auth', 'user', 'school', 'academic', 'payment', 'fee', 'attendance', 'settings', 'system'],
      default: 'system',
      index: true,
    },
    userId: { type: mongoose.Schema.Types.ObjectId },
    userName: { type: String, default: '' },
    userRole: { type: String, default: '' },
    targetType: { type: String, default: '' },
    targetId: { type: mongoose.Schema.Types.ObjectId },
    targetName: { type: String, default: '' },
    details: { type: mongoose.Schema.Types.Mixed, default: {} },
    ip: { type: String, default: '' },
    userAgent: { type: String, default: '' },
    requestId: { type: String, default: '' },
  },
  {
    timestamps: true,
  }
);

auditLogSchema.index({ createdAt: -1 });
auditLogSchema.index({ schoolId: 1, createdAt: -1 });
auditLogSchema.index({ action: 1, createdAt: -1 });

// AuditLog uses tenantPlugin with optional: true so schoolId can be null for super_admin actions.
auditLogSchema.plugin(tenantPlugin, { optional: true });

const AuditLog = mongoose.model('AuditLog', auditLogSchema);
export default AuditLog;
