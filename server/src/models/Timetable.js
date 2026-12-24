import mongoose from 'mongoose';
import tenantPlugin from '../plugins/tenantPlugin.js';

const timetableSchema = new mongoose.Schema(
  {
    classId: { type: mongoose.Schema.Types.ObjectId, ref: 'Class', required: true, index: true },
    sectionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Section', required: true, index: true },
    subjectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Subject', required: true },
    teacherId: { type: mongoose.Schema.Types.ObjectId, ref: 'Teacher', required: true },
    dayOfWeek: {
      type: String,
      enum: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'],
      required: true,
    },
    startTime: { type: String, required: true }, // e.g. "09:00"
    endTime: { type: String, required: true },   // e.g. "09:45"
    roomNo: { type: String, default: '', trim: true },
  },
  { timestamps: true }
);

timetableSchema.index({ schoolId: 1, classId: 1, sectionId: 1, dayOfWeek: 1 });
timetableSchema.index({ schoolId: 1, teacherId: 1, dayOfWeek: 1 });

timetableSchema.plugin(tenantPlugin);

const Timetable = mongoose.model('Timetable', timetableSchema);
export default Timetable;
