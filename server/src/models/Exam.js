import mongoose from 'mongoose';
import tenantPlugin from '../plugins/tenantPlugin.js';

const examSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true }, // e.g. "Term 1 Final Examination"
    academicYearId: { type: mongoose.Schema.Types.ObjectId, ref: 'AcademicYear' },
    classId: { type: mongoose.Schema.Types.ObjectId, ref: 'Class', required: true, index: true },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    description: { type: String, default: '', trim: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

examSchema.index({ schoolId: 1, classId: 1, startDate: -1 });

examSchema.plugin(tenantPlugin);

const Exam = mongoose.model('Exam', examSchema);
export default Exam;
