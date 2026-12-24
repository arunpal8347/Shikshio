import mongoose from 'mongoose';
import tenantPlugin from '../plugins/tenantPlugin.js';

const markSchema = new mongoose.Schema(
  {
    examId: { type: mongoose.Schema.Types.ObjectId, ref: 'Exam', required: true, index: true },
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true, index: true },
    subjectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Subject', required: true, index: true },
    marksObtained: { type: Number, required: true, min: 0 },
    maxMarks: { type: Number, required: true, default: 100, min: 1 },
    grade: { type: String, default: '', trim: true },
    remarks: { type: String, default: '', trim: true },
    enteredBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

markSchema.index({ schoolId: 1, examId: 1, studentId: 1, subjectId: 1 }, { unique: true });
markSchema.index({ schoolId: 1, studentId: 1 });

markSchema.plugin(tenantPlugin, {
  compoundIndexes: [
    { examId: 1, studentId: 1 },
  ],
});

const Mark = mongoose.model('Mark', markSchema);
export default Mark;
