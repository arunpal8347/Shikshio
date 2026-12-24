import mongoose from 'mongoose';
import tenantPlugin from '../plugins/tenantPlugin.js';

const classSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true }, // e.g. "Class 1", "Grade 10"
    order: { type: Number, default: 0 },
    academicYearId: { type: mongoose.Schema.Types.ObjectId, ref: 'AcademicYear' },
    classTeacherId: { type: mongoose.Schema.Types.ObjectId, ref: 'Teacher' },
    createdBy: { type: mongoose.Schema.Types.ObjectId },
  },
  { timestamps: true }
);

classSchema.plugin(tenantPlugin, {
  compoundIndexes: [
    { order: 1 },
    { academicYearId: 1 },
  ],
});

const Class = mongoose.model('Class', classSchema);
export default Class;
