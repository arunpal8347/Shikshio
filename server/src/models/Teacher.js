import mongoose from 'mongoose';
import tenantPlugin from '../plugins/tenantPlugin.js';

const teacherSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    employeeId: { type: String, default: '', trim: true },
    name: { type: String, required: true, trim: true },
    dob: { type: Date, required: true },
    gender: { type: String, enum: ['male', 'female', 'other'], default: 'female' },
    mobile: { type: String, required: true, trim: true },
    email: { type: String, default: '', trim: true, lowercase: true },
    address: { type: String, default: '', trim: true },
    qualification: { type: String, default: '', trim: true },
    joiningDate: { type: Date, default: Date.now },

    // Assignments
    subjects: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Subject' }],
    classes: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Class' }],
    sections: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Section' }],

    // Status & Mark-out
    status: {
      type: String,
      enum: ['active', 'inactive'],
      default: 'active',
      index: true,
    },
    leftAt: { type: Date, default: null },
    leftReason: { type: String, default: '' },
    leftRemarks: { type: String, default: '' },

    createdBy: { type: mongoose.Schema.Types.ObjectId },
    updatedBy: { type: mongoose.Schema.Types.ObjectId },
  },
  { timestamps: true }
);

teacherSchema.index({ schoolId: 1, mobile: 1 });
teacherSchema.index({ schoolId: 1, employeeId: 1 }, { sparse: true });

teacherSchema.plugin(tenantPlugin, {
  compoundIndexes: [
    { status: 1, name: 1 },
  ],
});

const Teacher = mongoose.model('Teacher', teacherSchema);
export default Teacher;
