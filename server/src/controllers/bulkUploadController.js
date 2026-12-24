import multer from 'multer';
import { BulkUploadService } from '../services/bulkUploadService.js';
import { runWithTenant } from '../utils/asyncLocalStorage.js';
import { successResponse, errorResponse } from '../utils/apiResponse.js';
import { AppError } from '../middleware/errorHandler.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB
  fileFilter: (req, file, cb) => {
    const allowed = [
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.ms-excel',
      'text/csv',
    ];
    if (allowed.includes(file.mimetype) || file.originalname.endsWith('.xlsx') || file.originalname.endsWith('.csv')) {
      cb(null, true);
    } else {
      cb(new AppError('Only .xlsx and .csv files are supported', 400));
    }
  },
});

export function createBulkUploadController(env) {
  const bulkService = new BulkUploadService(env);

  return {
    uploadMiddleware: (req, res, next) => {
      upload.single('file')(req, res, (err) => {
        const proceed = () => (err ? next(err) : next());
        if (req.schoolId) {
          return runWithTenant({ schoolId: req.schoolId, school: req.school }, proceed);
        }
        return proceed();
      });
    },

    /**
     * GET /api/v1/bulk-upload/template/:type
     */
    async downloadTemplate(req, res, next) {
      try {
        const { type } = req.params;
        let buffer;
        let filename;

        if (type === 'students') {
          buffer = await bulkService.generateStudentTemplate();
          filename = 'students_template.xlsx';
        } else if (type === 'teachers') {
          buffer = await bulkService.generateTeacherTemplate();
          filename = 'teachers_template.xlsx';
        } else {
          throw new AppError('Invalid template type', 400);
        }

        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        return res.send(buffer);
      } catch (err) { next(err); }
    },

    /**
     * POST /api/v1/bulk-upload/students
     */
    async uploadStudents(req, res, next) {
      try {
        if (!req.file) throw new AppError('File is required', 400);

        const result = await bulkService.importStudents({
          buffer: req.file.buffer,
          schoolId: req.schoolId,
          createdById: req.user.id,
        });

        return successResponse(res, result, `Import completed: ${result.successCount} created, ${result.errorCount} skipped/errors`);
      } catch (err) { next(err); }
    },

    /**
     * POST /api/v1/bulk-upload/credentials
     * Download generated credentials spreadsheet.
     */
    async downloadCredentials(req, res, next) {
      try {
        const { credentials } = req.body || {};
        if (!credentials || !Array.isArray(credentials)) {
          throw new AppError('Credentials list is required', 400);
        }

        const buffer = await bulkService.generateCredentialsSheet(credentials);

        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.setHeader('Content-Disposition', 'attachment; filename="credentials.xlsx"');
        return res.send(buffer);
      } catch (err) { next(err); }
    },
  };
}
