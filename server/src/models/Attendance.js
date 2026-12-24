import mongoose from 'mongoose';
import tenantPlugin from '../plugins/tenantPlugin.js';

const attendanceSchema = new mongoose.Schema(
  {
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true, index: true },
    classId: { type: mongoose.Schema.Types.ObjectId, ref: 'Class', required: true, index: true },
    sectionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Section', required: true, index: true },
    date: { type: Date, required: true, index: true }, // Normalized to UTC start of day
    status: {
      type: String,
      enum: ['present', 'absent', 'late', 'half_day', 'leave'],
      required: true,
    },
    remarks: { type: String, default: '', trim: true },
    markedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

// One attendance record per student per date per school
attendanceSchema.index({ schoolId: 1, studentId: 1, date: 1 }, { unique: true });
attendanceSchema.index({ schoolId: 1, classId: 1, sectionId: 1, date: 1 });
attendanceSchema.index({ schoolId: 1, date: 1, status: 1 });

attendanceSchema.plugin(tenantPlugin, {
  compoundIndexes: [
    { classId: 1, date: 1 },
  ],
});

const Attendance = mongoose.model('Attendance', attendanceSchema);
export default Attendance;
