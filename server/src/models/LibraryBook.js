import mongoose from 'mongoose';
import tenantPlugin from '../plugins/tenantPlugin.js';

const libraryBookSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    author: { type: String, default: '', trim: true },
    isbn: { type: String, default: '', trim: true },
    category: { type: String, default: 'General', trim: true },
    totalCopies: { type: Number, required: true, min: 1, default: 1 },
    availableCopies: { type: Number, required: true, min: 0, default: 1 },
    shelfCode: { type: String, default: '', trim: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

libraryBookSchema.plugin(tenantPlugin, {
  compoundIndexes: [
    { title: 1 },
    { category: 1 },
  ],
});

const LibraryBook = mongoose.model('LibraryBook', libraryBookSchema);
export default LibraryBook;
