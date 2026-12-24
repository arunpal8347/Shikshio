import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { v4 as uuidv4 } from 'uuid';
import { AppError } from '../middleware/errorHandler.js';
import logger from '../config/logger.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const UPLOADS_ROOT = path.resolve(__dirname, '../../../uploads');

/**
 * Inspect buffer magic bytes to verify genuine JPEG, PNG, or WEBP image.
 * Never trust file extensions or Content-Type headers alone.
 */
export function detectImageType(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) {
    return null;
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { ext: 'jpg', mime: 'image/jpeg' };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { ext: 'png', mime: 'image/png' };
  }

  // WEBP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { ext: 'webp', mime: 'image/webp' };
  }

  return null;
}

function isCloudinaryConfigured(env) {
  return Boolean(
    env?.CLOUDINARY_CLOUD_NAME &&
      env?.CLOUDINARY_API_KEY &&
      env?.CLOUDINARY_API_SECRET
  );
}

async function cloudinaryRequest(endpoint, params, env, fileBlob = null, fileName = null) {
  const timestamp = Math.floor(Date.now() / 1000);
  const signable = { ...params, timestamp };
  const sortedKeys = Object.keys(signable)
    .filter((k) => signable[k] !== undefined && signable[k] !== '')
    .sort();
  const signatureBase = sortedKeys.map((k) => `${k}=${signable[k]}`).join('&') + env.CLOUDINARY_API_SECRET;
  const signature = crypto.createHash('sha1').update(signatureBase).digest('hex');

  const formData = new FormData();
  for (const k of sortedKeys) {
    formData.append(k, String(signable[k]));
  }
  formData.append('api_key', env.CLOUDINARY_API_KEY);
  formData.append('signature', signature);
  if (fileBlob) {
    formData.append('file', fileBlob, fileName || 'image.jpg');
  }

  const url = `https://api.cloudinary.com/v1_1/${env.CLOUDINARY_CLOUD_NAME}/image/${endpoint}`;
  const resp = await fetch(url, { method: 'POST', body: formData });
  const data = await resp.json();
  if (!resp.ok) {
    throw new Error(data?.error?.message || `Cloudinary ${endpoint} failed`);
  }
  return data;
}

/**
 * Delete a previously stored tenant image (local file or Cloudinary asset).
 */
export async function deleteTenantImage({ schoolId, publicId, env }) {
  if (!publicId) return;

  try {
    if (publicId.startsWith('local:')) {
      const safeName = path.basename(publicId.slice('local:'.length));
      if (!/^[a-zA-Z0-9_-]+\.(jpg|png|webp)$/.test(safeName)) return;
      const targetPath = path.join(UPLOADS_ROOT, String(schoolId), safeName);
      if (fs.existsSync(targetPath)) {
        fs.unlinkSync(targetPath);
      }
      return;
    }

    if (isCloudinaryConfigured(env)) {
      await cloudinaryRequest('destroy', { public_id: publicId }, env);
    }
  } catch (err) {
    logger.warn({ err, schoolId, publicId }, 'Failed to delete old image asset');
  }
}

/**
 * Validate magic bytes, delete any previous image, and upload the new image
 * either to Cloudinary (if configured) or to tenant-scoped local storage.
 */
export async function uploadTenantImage({ buffer, schoolId, folder = 'general', oldPublicId = '', env }) {
  if (!buffer || buffer.length === 0) {
    throw new AppError('Image file is required', 400);
  }
  if (buffer.length > 1 * 1024 * 1024) {
    throw new AppError('Image size must not exceed 1 MB', 400);
  }

  const detected = detectImageType(buffer);
  if (!detected) {
    throw new AppError('Invalid image file. Only genuine JPEG, PNG, or WEBP images are allowed.', 400);
  }

  // Delete previous asset first so DB/storage never accumulates orphaned files
  if (oldPublicId) {
    await deleteTenantImage({ schoolId, publicId: oldPublicId, env });
  }

  const sid = String(schoolId);

  if (isCloudinaryConfigured(env)) {
    try {
      const blob = new Blob([buffer], { type: detected.mime });
      const uploadFolder = `school-erp/${sid}/${folder}`;
      const result = await cloudinaryRequest('upload', { folder: uploadFolder }, env, blob, `img.${detected.ext}`);
      return {
        url: result.secure_url,
        publicId: result.public_id,
      };
    } catch (err) {
      logger.error({ err, schoolId: sid, folder }, 'Cloudinary upload failed');
      throw new AppError('Failed to upload image to cloud storage', 502);
    }
  }

  // Secure local disk fallback (tenant-scoped directory + random UUID filename)
  const schoolDir = path.join(UPLOADS_ROOT, sid);
  fs.mkdirSync(schoolDir, { recursive: true });

  const fileName = `${folder}_${uuidv4()}.${detected.ext}`;
  const fullPath = path.join(schoolDir, fileName);
  fs.writeFileSync(fullPath, buffer);

  return {
    url: `/api/v1/media/${sid}/${fileName}`,
    publicId: `local:${fileName}`,
  };
}
