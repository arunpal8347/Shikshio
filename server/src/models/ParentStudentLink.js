import mongoose from 'mongoose';
import tenantPlugin from '../plugins/tenantPlugin.js';

const parentStudentLinkSchema = new mongoose.Schema(
  {
    parentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Parent', required: true, index: true },
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true, index: true },
    relationship: {
      type: String,
      enum: ['Father', 'Mother', 'Guardian', 'Other'],
      default: 'Father',
    },
    isPrimary: { type: Boolean, default: true },
  },
  { timestamps: true }
);

parentStudentLinkSchema.index({ schoolId: 1, parentId: 1, studentId: 1 }, { unique: true });

parentStudentLinkSchema.plugin(tenantPlugin);

const ParentStudentLink = mongoose.model('ParentStudentLink', parentStudentLinkSchema);
export default ParentStudentLink;
