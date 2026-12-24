import mongoose from 'mongoose';
import tenantPlugin from '../plugins/tenantPlugin.js';

const subjectSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true }, // e.g. "Mathematics", "Science"
    code: { type: String, default: '', trim: true, uppercase: true },
    classId: { type: mongoose.Schema.Types.ObjectId, ref: 'Class', index: true },
    teacherId: { type: mongoose.Schema.Types.ObjectId, ref: 'Teacher' },
    isOptional: { type: Boolean, default: false },
    createdBy: { type: mongoose.Schema.Types.ObjectId },
  },
  { timestamps: true }
);

subjectSchema.plugin(tenantPlugin, {
  compoundIndexes: [
    { classId: 1, name: 1 },
  ],
});

const Subject = mongoose.model('Subject', subjectSchema);
export default Subject;
