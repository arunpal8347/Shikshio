import { z } from 'zod';
import LibraryBook from '../models/LibraryBook.js';
import BookIssue from '../models/BookIssue.js';
import Student from '../models/Student.js';
import Parent from '../models/Parent.js';
import ParentStudentLink from '../models/ParentStudentLink.js';
import { writeAuditLog } from '../services/auditService.js';
import { escapeRegex } from '../utils/sanitize.js';
import { successResponse } from '../utils/apiResponse.js';
import { AppError } from '../middleware/errorHandler.js';

export function createLibraryController() {
  return {
    /**
     * GET /api/v1/library/books
     */
    async listBooks(req, res, next) {
      try {
        const rawSearch = req.query.search ? String(req.query.search).trim().slice(0, 100) : '';
        const search = rawSearch ? escapeRegex(rawSearch) : '';
        const filter = search
          ? {
              $or: [
                { title: { $regex: search, $options: 'i' } },
                { author: { $regex: search, $options: 'i' } },
                { isbn: { $regex: search, $options: 'i' } },
              ],
            }
          : {};
        const books = await LibraryBook.find(filter).sort('title').limit(100);
        return successResponse(res, books);
      } catch (err) { next(err); }
    },

    /**
     * POST /api/v1/library/books
     */
    async addBook(req, res, next) {
      try {
        const schema = z.object({
          title: z.string().min(1).max(200).trim(),
          author: z.string().max(150).trim().optional().default(''),
          isbn: z.string().max(50).trim().optional().default(''),
          category: z.string().max(80).trim().optional().default('General'),
          totalCopies: z.number().int().min(1).max(1000).default(1),
          shelfCode: z.string().max(50).trim().optional().default(''),
        }).strict();

        const data = schema.parse(req.body);
        const book = await LibraryBook.create({
          ...data,
          availableCopies: data.totalCopies,
          createdBy: req.user.id,
        });

        return successResponse(res, book, 'Book added to library', 201);
      } catch (err) {
        if (err instanceof z.ZodError) return res.status(400).json({ success: false, message: 'Validation error', errors: err.issues });
        next(err);
      }
    },

    /**
     * GET /api/v1/library/issues
     * Admin/Teacher see all; Student/Parent see only their own student(s)' issued books.
     */
    async listIssues(req, res, next) {
      try {
        const filter = {};
        if (req.query.status && ['issued', 'returned'].includes(req.query.status)) {
          filter.status = req.query.status;
        }

        if (req.user.role === 'student') {
          const st = await Student.findOne({ userId: req.user.id });
          if (!st) return successResponse(res, []);
          filter.studentId = st._id;
        } else if (req.user.role === 'parent') {
          const parent = await Parent.findOne({ userId: req.user.id });
          if (!parent) return successResponse(res, []);
          const links = await ParentStudentLink.find({ parentId: parent._id });
          filter.studentId = { $in: links.map((l) => l.studentId) };
        }

        const issues = await BookIssue.find(filter)
          .sort('-issuedAt')
          .limit(100)
          .populate('bookId', 'title author isbn shelfCode')
          .populate('studentId', 'name admissionNo');

        return successResponse(res, issues);
      } catch (err) { next(err); }
    },

    /**
     * POST /api/v1/library/issue
     */
    async issueBook(req, res, next) {
      try {
        const schema = z.object({
          bookId: z.string().regex(/^[0-9a-fA-F]{24}$/),
          studentId: z.string().regex(/^[0-9a-fA-F]{24}$/),
          dueDate: z.string().or(z.date()),
          remarks: z.string().max(200).trim().optional().default(''),
        }).strict();

        const data = schema.parse(req.body);
        const student = await Student.findOne({ _id: data.studentId, status: 'active' });
        if (!student) throw new AppError('Active student not found', 404);

        const book = await LibraryBook.findOneAndUpdate(
          { _id: data.bookId, availableCopies: { $gt: 0 } },
          { $inc: { availableCopies: -1 } },
          { new: true }
        );
        if (!book) throw new AppError('Book unavailable or out of stock', 400);

        const issue = await BookIssue.create({
          bookId: book._id,
          studentId: student._id,
          dueDate: new Date(data.dueDate),
          remarks: data.remarks,
          issuedBy: req.user.id,
        });

        await writeAuditLog({
          action: 'library_book_issued',
          category: 'system',
          userId: req.user.id,
          userName: req.user.name,
          userRole: req.user.role,
          targetType: 'Student',
          targetId: student._id,
          targetName: student.name,
          details: { bookTitle: book.title },
          ip: req.ip,
          requestId: req.id,
        });

        return successResponse(res, issue, 'Book issued successfully', 201);
      } catch (err) {
        if (err instanceof z.ZodError) return res.status(400).json({ success: false, message: 'Validation error', errors: err.issues });
        next(err);
      }
    },

    /**
     * POST /api/v1/library/return/:issueId
     */
    async returnBook(req, res, next) {
      try {
        const schema = z.object({
          fineAmount: z.number().min(0).optional().default(0),
          remarks: z.string().max(200).trim().optional().default(''),
        }).strict();

        const data = schema.parse(req.body || {});
        const updateFields = {
          status: 'returned',
          returnedAt: new Date(),
          fineAmount: data.fineAmount,
          returnedBy: req.user.id,
        };
        if (data.remarks) updateFields.remarks = data.remarks;

        // Atomic status transition prevents double-return stock inflation
        const issue = await BookIssue.findOneAndUpdate(
          { _id: req.params.issueId, status: 'issued' },
          { $set: updateFields },
          { new: true }
        );
        if (!issue) {
          const exists = await BookIssue.findById(req.params.issueId);
          if (!exists) throw new AppError('Issue record not found', 404);
          throw new AppError('Book already returned', 400);
        }

        await LibraryBook.updateOne({ _id: issue.bookId }, { $inc: { availableCopies: 1 } });

        return successResponse(res, issue, 'Book marked as returned');
      } catch (err) {
        if (err instanceof z.ZodError) return res.status(400).json({ success: false, message: 'Validation error', errors: err.issues });
        next(err);
      }
    },
  };
}
