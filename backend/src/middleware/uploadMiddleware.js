import crypto from 'crypto';
import fs from 'fs';
import fsPromises from 'fs/promises';
import path from 'path';
import multer from 'multer';
import { fileURLToPath } from 'url';
import AppError from '../utils/AppError.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const UPLOADS_DIR = path.resolve(__dirname, '../../uploads');
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const ALLOWED_MIME_TO_EXT = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

const storage = multer.diskStorage({
  destination(_req, _file, cb) {
    cb(null, UPLOADS_DIR);
  },
  filename(_req, file, cb) {
    const ext = ALLOWED_MIME_TO_EXT[file.mimetype] || '.bin';
    cb(null, `${crypto.randomUUID()}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: 1,
  },
  fileFilter(_req, file, cb) {
    if (!ALLOWED_MIME_TO_EXT[file.mimetype]) {
      return cb(
        new AppError('Only JPG, PNG, and WebP photographs are allowed.', 400)
      );
    }
    return cb(null, true);
  },
});

export function uploadSinglePhoto(req, res, next) {
  upload.single('photo')(req, res, (err) => {
    if (!err) return next();
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return next(new AppError('Photograph size must be 5 MB or less.', 400));
      }
      return next(new AppError(`File upload error: ${err.message}`, 400));
    }
    return next(err);
  });
}

function matchesImageSignature(buffer, mimeType) {
  if (!buffer || buffer.length < 12) return false;

  if (mimeType === 'image/jpeg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }

  if (mimeType === 'image/png') {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47 &&
      buffer[4] === 0x0d &&
      buffer[5] === 0x0a &&
      buffer[6] === 0x1a &&
      buffer[7] === 0x0a
    );
  }

  if (mimeType === 'image/webp') {
    return (
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }

  return false;
}

export async function removeUploadedFile(filePath) {
  if (!filePath) return;
  try {
    await fsPromises.unlink(filePath);
  } catch {
    // Ignore if already removed
  }
}

export async function validateUploadedImage(req, _res, next) {
  if (!req.file) {
    return next(new AppError('Activity photograph is required.', 400));
  }

  try {
    const fileBuffer = await fsPromises.readFile(req.file.path);
    if (!matchesImageSignature(fileBuffer, req.file.mimetype)) {
      await removeUploadedFile(req.file.path);
      return next(
        new AppError(
          'Uploaded file content is not a valid JPG, PNG, or WebP image.',
          400
        )
      );
    }

    req.file.sha256Hash = crypto
      .createHash('sha256')
      .update(fileBuffer)
      .digest('hex');

    return next();
  } catch (err) {
    await removeUploadedFile(req.file.path);
    return next(err);
  }
}
