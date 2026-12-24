import mongoose from 'mongoose';
import tenantPlugin from '../plugins/tenantPlugin.js';

const bulkImportJobSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: ['students', 'teachers', 'fees'],
      required: true,
    },
    status: {
      type: String,
      enum: ['pending', 'processing', 'completed', 'failed'],
      default: 'pending',
      index: true,
    },
    fileName: { type: String, default: '' },
    totalRows: { type: Number, default: 0 },
    successCount: { type: Number, default: 0 },
    errorCount: { type: Number, default: 0 },
    errors: [
      {
        row: { type: Number },
        data: { type: mongoose.Schema.Types.Mixed },
        message: { type: String },
      },
    ],
    summary: { type: String, default: '' },
    createdBy: { type: mongoose.Schema.Types.ObjectId },
  },
  {
    timestamps: true,
    suppressReservedKeysWarning: true,
  }
);

bulkImportJobSchema.plugin(tenantPlugin, {
  compoundIndexes: [
    { type: 1, createdAt: -1 },
  ],
});

const BulkImportJob = mongoose.model('BulkImportJob', bulkImportJobSchema);
export default BulkImportJob;
