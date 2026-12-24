import mongoose from 'mongoose';
import tenantPlugin from '../plugins/tenantPlugin.js';

const homeworkSubmissionSchema = new mongoose.Schema(
  {
    homeworkId: { type: mongoose.Schema.Types.ObjectId, ref: 'Homework', required: true, index: true },
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true, index: true },
    textAnswer: { type: String, default: '', trim: true },
    answers: { type: [Number], default: [] },
    score: { type: Number, default: null },
    totalMarks: { type: Number, default: null },
    submittedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

homeworkSubmissionSchema.index({ schoolId: 1, homeworkId: 1, studentId: 1 }, { unique: true });

homeworkSubmissionSchema.plugin(tenantPlugin);

const HomeworkSubmission = mongoose.model('HomeworkSubmission', homeworkSubmissionSchema);
export default HomeworkSubmission;
