import mongoose from 'mongoose';
import tenantPlugin from '../plugins/tenantPlugin.js';

const feeHeadSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true }, // e.g. "Tuition Fee", "Transport Fee"
    type: {
      type: String,
      enum: ['tuition', 'transport', 'exam', 'admission', 'hostel', 'library', 'activity', 'other'],
      default: 'tuition',
    },
    description: { type: String, default: '', trim: true },
    isRecurring: { type: Boolean, default: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId },
  },
  { timestamps: true }
);

feeHeadSchema.index({ schoolId: 1, name: 1 }, { unique: true });

feeHeadSchema.plugin(tenantPlugin);

const FeeHead = mongoose.model('FeeHead', feeHeadSchema);
export default FeeHead;
