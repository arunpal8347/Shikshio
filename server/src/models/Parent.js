import mongoose from 'mongoose';
import tenantPlugin from '../plugins/tenantPlugin.js';

const parentSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true },
    mobile: { type: String, required: true, trim: true },
    email: { type: String, default: '', trim: true, lowercase: true },
    occupation: { type: String, default: '', trim: true },
    address: { type: String, default: '', trim: true },

    status: {
      type: String,
      enum: ['active', 'inactive'],
      default: 'active',
      index: true,
    },

    createdBy: { type: mongoose.Schema.Types.ObjectId },
    updatedBy: { type: mongoose.Schema.Types.ObjectId },
  },
  { timestamps: true }
);

parentSchema.index({ schoolId: 1, mobile: 1 }, { unique: true });

parentSchema.plugin(tenantPlugin, {
  compoundIndexes: [
    { status: 1, name: 1 },
  ],
});

const Parent = mongoose.model('Parent', parentSchema);
export default Parent;
