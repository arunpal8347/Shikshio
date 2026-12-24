import mongoose from 'mongoose';
import tenantPlugin from '../plugins/tenantPlugin.js';

const feeStructureSchema = new mongoose.Schema(
  {
    classId: { type: mongoose.Schema.Types.ObjectId, ref: 'Class', required: true, index: true },
    feeHeadId: { type: mongoose.Schema.Types.ObjectId, ref: 'FeeHead', required: true, index: true },
    amount: { type: Number, required: true, min: 0 },
    term: {
      type: String,
      enum: ['monthly', 'quarterly', 'half_yearly', 'annual', 'one_time'],
      default: 'monthly',
    },
    dueDate: { type: Date, required: true },
    gracePeriodDays: { type: Number, default: 0, min: 0 },
    lateFeePerDay: { type: Number, default: 0, min: 0 },
    flatLateFee: { type: Number, default: 0, min: 0 },
    effectiveFrom: { type: Date, default: Date.now },
    academicYearId: { type: mongoose.Schema.Types.ObjectId, ref: 'AcademicYear' },
    createdBy: { type: mongoose.Schema.Types.ObjectId },
  },
  { timestamps: true }
);

feeStructureSchema.index({ schoolId: 1, classId: 1, feeHeadId: 1, term: 1, effectiveFrom: 1 });

feeStructureSchema.plugin(tenantPlugin, {
  compoundIndexes: [
    { classId: 1, feeHeadId: 1 },
  ],
});

const FeeStructure = mongoose.model('FeeStructure', feeStructureSchema);
export default FeeStructure;
