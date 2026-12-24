import mongoose from 'mongoose';
import tenantPlugin from '../plugins/tenantPlugin.js';

const studentSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    admissionNo: { type: String, required: true, trim: true },
    name: { type: String, required: true, trim: true },
    dob: { type: Date, required: true },
    gender: { type: String, enum: ['male', 'female', 'other'], default: 'male' },
    classId: { type: mongoose.Schema.Types.ObjectId, ref: 'Class', required: true, index: true },
    sectionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Section', required: true, index: true },
    rollNo: { type: String, default: '', trim: true },
    mobile: { type: String, required: true, trim: true },
    email: { type: String, default: '', trim: true, lowercase: true },
    address: { type: String, default: '', trim: true },
    bloodGroup: { type: String, default: '', trim: true },
    category: { type: String, default: 'General', trim: true },
    previousSchool: { type: String, default: '', trim: true },

    // Profile Photo (ID Card) with strict change limit
    photoUrl: { type: String, default: '', trim: true },
    photoPublicId: { type: String, default: '', trim: true },
    photoUpdateCount: { type: Number, default: 0 },
    photoMaxChanges: { type: Number, default: 2 },

    // Parent details
    parentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Parent', index: true },
    parentName: { type: String, default: '', trim: true },
    parentMobile: { type: String, default: '', trim: true },
    parentRelation: { type: String, default: 'Father', trim: true },

    // Status & Mark-out
    status: {
      type: String,
      enum: ['active', 'inactive'],
      default: 'active',
      index: true,
    },
    leftAt: { type: Date, default: null },
    leftReason: {
      type: String,
      enum: ['transferred', 'passed_out', 'dropped_out', 'fees_default', 'other', ''],
      default: '',
    },
    leftRemarks: { type: String, default: '' },

    createdBy: { type: mongoose.Schema.Types.ObjectId },
    updatedBy: { type: mongoose.Schema.Types.ObjectId },
  },
  { timestamps: true }
);

studentSchema.index({ schoolId: 1, admissionNo: 1 }, { unique: true });
studentSchema.index({ schoolId: 1, classId: 1, sectionId: 1, status: 1 });
studentSchema.index({ schoolId: 1, mobile: 1 });

studentSchema.plugin(tenantPlugin, {
  compoundIndexes: [
    { status: 1, name: 1 },
  ],
});

const Student = mongoose.model('Student', studentSchema);
export default Student;
