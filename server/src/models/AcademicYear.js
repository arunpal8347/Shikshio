import mongoose from 'mongoose';
import tenantPlugin from '../plugins/tenantPlugin.js';

const academicYearSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true }, // e.g. "2024-2025"
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    isCurrent: { type: Boolean, default: false },
    createdBy: { type: mongoose.Schema.Types.ObjectId },
  },
  { timestamps: true }
);

academicYearSchema.plugin(tenantPlugin, {
  compoundIndexes: [
    { isCurrent: 1 },
  ],
});

const AcademicYear = mongoose.model('AcademicYear', academicYearSchema);
export default AcademicYear;
