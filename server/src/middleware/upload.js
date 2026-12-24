import multer from 'multer';
import { AppError } from './errorHandler.js';
import { runWithTenant } from '../utils/asyncLocalStorage.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 1 * 1024 * 1024 }, // 1 MB max to minimize storage/bandwidth cost
  fileFilter: (req, file, cb) => {
    const allowed = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowed.includes(file.mimetype)) {
      return cb(new AppError('Only JPEG, PNG, and WEBP images are allowed', 400));
    }
    cb(null, true);
  },
});

export function uploadSingleImage(fieldName = 'photo') {
  return (req, res, next) => {
    upload.single(fieldName)(req, res, (err) => {
      const proceed = () => {
        if (err) {
          if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
            return next(new AppError('Image file size must not exceed 1 MB', 400));
          }
          return next(err);
        }
        next();
      };

      // Multer stream callbacks drop AsyncLocalStorage context — restore tenant context explicitly
      if (req.schoolId) {
        return runWithTenant({ schoolId: req.schoolId, school: req.school }, proceed);
      }
      return proceed();
    });
  };
}
