import mongoose from 'mongoose';
import tenantPlugin from '../plugins/tenantPlugin.js';

const bookIssueSchema = new mongoose.Schema(
  {
    bookId: { type: mongoose.Schema.Types.ObjectId, ref: 'LibraryBook', required: true, index: true },
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true, index: true },
    issuedAt: { type: Date, default: Date.now },
    dueDate: { type: Date, required: true },
    returnedAt: { type: Date, default: null },
    status: { type: String, enum: ['issued', 'returned'], default: 'issued', index: true },
    fineAmount: { type: Number, default: 0, min: 0 },
    remarks: { type: String, default: '', trim: true },
    issuedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    returnedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

bookIssueSchema.plugin(tenantPlugin, {
  compoundIndexes: [
    { studentId: 1, status: 1 },
    { bookId: 1, status: 1 },
  ],
});

const BookIssue = mongoose.model('BookIssue', bookIssueSchema);
export default BookIssue;
