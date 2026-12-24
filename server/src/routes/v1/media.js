import { Router } from 'express';
import fs from 'fs';
import path from 'path';
import mongoose from 'mongoose';
import { UPLOADS_ROOT } from '../../services/mediaService.js';

export function createMediaRoutes() {
  const router = Router();

  /**
   * GET /api/v1/media/:schoolId/:filename
   * Tenant-isolated image serving: only serves assets belonging to the resolved Host school.
   */
  router.get('/:schoolId/:filename', (req, res) => {
    const { schoolId, filename } = req.params;

    if (!mongoose.Types.ObjectId.isValid(schoolId)) {
      return res.status(400).json({ success: false, message: 'Invalid school ID' });
    }

    if (!req.schoolId || req.schoolId.toString() !== schoolId) {
      return res.status(403).json({ success: false, message: 'Access denied to media of another school' });
    }

    const safeName = path.basename(filename);
    if (safeName !== filename || !/^[a-zA-Z0-9_-]+\.(jpg|png|webp)$/.test(safeName)) {
      return res.status(400).json({ success: false, message: 'Invalid media filename' });
    }

    const filePath = path.join(UPLOADS_ROOT, schoolId, safeName);
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ success: false, message: 'Media not found' });
    }

    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=3600');
    return res.sendFile(filePath);
  });

  return router;
}
