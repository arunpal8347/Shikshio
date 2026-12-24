import mongoose from 'mongoose';
import tenantPlugin from '../plugins/tenantPlugin.js';

const staffAttendanceSchema = new mongoose.Schema(
  {
    teacherId: { type: mongoose.Schema.Types.ObjectId, ref: 'Teacher', required: true, index: true },
    date: { type: Date, required: true, index: true }, // Normalized to UTC start of day
    status: {
      type: String,
      enum: ['present', 'absent', 'late', 'half_day', 'leave'],
      required: true,
    },
    remarks: { type: String, default: '', trim: true },
    markedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

staffAttendanceSchema.index({ schoolId: 1, teacherId: 1, date: 1 }, { unique: true });
staffAttendanceSchema.index({ schoolId: 1, date: 1, status: 1 });

staffAttendanceSchema.plugin(tenantPlugin);

const StaffAttendance = mongoose.model('StaffAttendance', staffAttendanceSchema);
export default StaffAttendance;
