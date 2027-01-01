import mongoose from 'mongoose';

const platformSettingsSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      default: 'global',
      unique: true,
    },
    // Email master controls across all schools (Super Admin controlled)
    absentEmailEnabled: { type: Boolean, default: false },       // OFF by default to save email cost
    feeReceiptEmailEnabled: { type: Boolean, default: true },    // ON by default
    feeReminderEmailEnabled: { type: Boolean, default: true },   // ON by default
    subscriptionEmailEnabled: { type: Boolean, default: true },  // ON by default
    authEmailEnabled: { type: Boolean, default: true },          // ON by default
    // Company & Owner Billing Details printed on all SaaS subscription receipts
    billingCompanyName: { type: String, default: '' },
    billingOwnerName: { type: String, default: '' },
    billingPhone: { type: String, default: '' },
    billingAddress: { type: String, default: '' },
    billingGstin: { type: String, default: '' },
    billingSupportEmail: { type: String, default: '' },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'SuperAdmin' },
  },
  { timestamps: true }
);

/**
 * Retrieve singleton global settings document, initializing defaults if absent.
 */
platformSettingsSchema.statics.getGlobal = async function () {
  let doc = await this.findOne({ key: 'global' });
  if (!doc) {
    doc = await this.findOneAndUpdate(
      { key: 'global' },
      { $setOnInsert: { key: 'global' } },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
  }
  return doc;
};

const PlatformSettings = mongoose.model('PlatformSettings', platformSettingsSchema);
export default PlatformSettings;
