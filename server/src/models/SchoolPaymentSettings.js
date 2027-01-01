import mongoose from 'mongoose';
import tenantPlugin from '../plugins/tenantPlugin.js';

const schoolPaymentSettingsSchema = new mongoose.Schema(
  {
    // Encrypted with AES-256-GCM
    encryptedKeyId: { type: String, default: '' },
    encryptedKeySecret: { type: String, default: '' },
    encryptedWebhookSecret: { type: String, default: '' },

    mode: {
      type: String,
      enum: ['test', 'live'],
      default: 'test',
    },
    isConfigured: { type: Boolean, default: false },
    isEnabled: { type: Boolean, default: true },
    lastTestedAt: { type: Date },
    testResult: { type: String, default: '' },

    updatedBy: { type: mongoose.Schema.Types.ObjectId },
  },
  { timestamps: true }
);

// One settings doc per school (unique index handled by tenantPlugin)
schoolPaymentSettingsSchema.plugin(tenantPlugin, { uniqueSchoolId: true });

const SchoolPaymentSettings = mongoose.model('SchoolPaymentSettings', schoolPaymentSettingsSchema);
export default SchoolPaymentSettings;
