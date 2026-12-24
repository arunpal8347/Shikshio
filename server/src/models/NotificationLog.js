import mongoose from 'mongoose';
import tenantPlugin from '../plugins/tenantPlugin.js';

const notificationLogSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: ['absent_alert', 'fee_reminder', 'fee_receipt', 'general_notice'],
      required: true,
      index: true,
    },
    recipientId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
    recipientEmail: { type: String, default: '' },
    recipientMobile: { type: String, default: '' },
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', index: true },
    date: { type: Date }, // For deduplication (e.g. absent date)
    status: {
      type: String,
      enum: ['sent', 'failed', 'queued'],
      default: 'sent',
      index: true,
    },
    subject: { type: String, default: '' },
    message: { type: String, default: '' },
    error: { type: String, default: '' },
  },
  { timestamps: true }
);

// Compound index for deduplication: one absent alert per student per date
notificationLogSchema.index({ schoolId: 1, type: 1, studentId: 1, date: 1 });

notificationLogSchema.plugin(tenantPlugin);

const NotificationLog = mongoose.model('NotificationLog', notificationLogSchema);
export default NotificationLog;
