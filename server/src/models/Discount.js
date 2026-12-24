import mongoose from 'mongoose';
import tenantPlugin from '../plugins/tenantPlugin.js';

const discountSchema = new mongoose.Schema(
  {
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true, index: true },
    feeHeadId: { type: mongoose.Schema.Types.ObjectId, ref: 'FeeHead' }, // null means applicable to all heads
    name: { type: String, required: true, trim: true }, // e.g. "Sibling Discount", "Merit Scholarship"
    type: {
      type: String,
      enum: ['percentage', 'fixed'],
      required: true,
    },
    value: { type: Number, required: true, min: 0 },
    reason: { type: String, required: true, trim: true },
    validUntil: { type: Date, default: null },
    isActive: { type: Boolean, default: true },
    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

discountSchema.index({ schoolId: 1, studentId: 1, isActive: 1 });

discountSchema.plugin(tenantPlugin);

const Discount = mongoose.model('Discount', discountSchema);
export default Discount;
