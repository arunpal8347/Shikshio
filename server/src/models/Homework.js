import mongoose from 'mongoose';
import tenantPlugin from '../plugins/tenantPlugin.js';

const mcqQuestionSchema = new mongoose.Schema(
  {
    questionText: { type: String, required: true, trim: true },
    options: {
      type: [String],
      validate: [(arr) => Array.isArray(arr) && arr.length >= 2 && arr.length <= 6, '2 to 6 options required'],
    },
    correctIndex: { type: Number, required: true, min: 0 },
    marks: { type: Number, default: 1, min: 1 },
  },
  { _id: true }
);

const homeworkSchema = new mongoose.Schema(
  {
    classId: { type: mongoose.Schema.Types.ObjectId, ref: 'Class', required: true, index: true },
    sectionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Section', required: true, index: true },
    subjectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Subject', required: true, index: true },
    teacherId: { type: mongoose.Schema.Types.ObjectId, ref: 'Teacher', default: null, index: true },
    type: { type: String, enum: ['text', 'mcq'], default: 'text' },
    title: { type: String, required: true, trim: true },
    description: { type: String, required: true, trim: true },
    questions: { type: [mcqQuestionSchema], default: [] },
    dueDate: { type: Date, required: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

homeworkSchema.index({ schoolId: 1, classId: 1, sectionId: 1, dueDate: -1 });

homeworkSchema.plugin(tenantPlugin, {
  compoundIndexes: [
    { classId: 1, sectionId: 1 },
  ],
});

const Homework = mongoose.model('Homework', homeworkSchema);
export default Homework;
