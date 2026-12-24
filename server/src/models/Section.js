import mongoose from 'mongoose';
import tenantPlugin from '../plugins/tenantPlugin.js';

const sectionSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true }, // e.g. "A", "B", "Rose"
    classId: { type: mongoose.Schema.Types.ObjectId, ref: 'Class', required: true, index: true },
    roomNo: { type: String, default: '', trim: true },
    classTeacherId: { type: mongoose.Schema.Types.ObjectId, ref: 'Teacher' },
    createdBy: { type: mongoose.Schema.Types.ObjectId },
  },
  { timestamps: true }
);

sectionSchema.plugin(tenantPlugin, {
  compoundIndexes: [
    { classId: 1, name: 1 },
  ],
});

const Section = mongoose.model('Section', sectionSchema);
export default Section;
