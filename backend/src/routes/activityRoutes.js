import { Router } from 'express';
import { body, param, query as queryValidator } from 'express-validator';
import {
  createActivity,
  getEvidencePhoto,
  listActivities,
  listMyActivities,
} from '../controllers/activityController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import {
  removeUploadedFile,
  uploadSinglePhoto,
  validateUploadedImage,
} from '../middleware/uploadMiddleware.js';
import validateRequest from '../middleware/validateRequest.js';
import {
  ACTIVITY_STATUSES,
  ALLOWED_ACTIVITY_CATEGORIES,
} from '../utils/constants.js';

const router = Router();

// Clean up uploaded file if express-validator rejects body fields
function cleanupOnValidationError(req, res, next) {
  return validateRequest(req, res, async (err) => {
    if (err && req.file?.path) {
      await removeUploadedFile(req.file.path);
    }
    next(err);
  });
}

router.get(
  '/evidence/:cid',
  [
    param('cid')
      .trim()
      .matches(/^[a-zA-Z0-9]{10,128}$/)
      .withMessage('Invalid IPFS CID format'),
  ],
  validateRequest,
  getEvidencePhoto
);

router.get(
  '/',
  authenticate,
  [
    queryValidator('status')
      .optional()
      .toUpperCase()
      .isIn(ACTIVITY_STATUSES)
      .withMessage(`status must be one of: ${ACTIVITY_STATUSES.join(', ')}`),
    queryValidator('category')
      .optional()
      .isIn(ALLOWED_ACTIVITY_CATEGORIES)
      .withMessage(`category must be one of: ${ALLOWED_ACTIVITY_CATEGORIES.join(', ')}`),
  ],
  validateRequest,
  listActivities
);

router.get(
  '/my',
  authenticate,
  [
    queryValidator('status')
      .optional()
      .toUpperCase()
      .isIn(ACTIVITY_STATUSES)
      .withMessage(`status must be one of: ${ACTIVITY_STATUSES.join(', ')}`),
  ],
  validateRequest,
  listMyActivities
);

router.post(
  '/',
  authenticate,
  uploadSinglePhoto,
  validateUploadedImage,
  [
    body('title')
      .trim()
      .notEmpty()
      .withMessage('Activity title is required')
      .isLength({ min: 5, max: 180 })
      .withMessage('Activity title must be between 5 and 180 characters'),
    body('category')
      .trim()
      .isIn(ALLOWED_ACTIVITY_CATEGORIES)
      .withMessage(
        `Category must be one of: ${ALLOWED_ACTIVITY_CATEGORIES.join(', ')}`
      ),
    body('description')
      .trim()
      .notEmpty()
      .withMessage('Description is required')
      .isLength({ min: 15, max: 2000 })
      .withMessage('Description must be between 15 and 2000 characters'),
    body('activityDate')
      .notEmpty()
      .withMessage('Activity date is required')
      .isISO8601({ strict: true })
      .withMessage('Activity date must be a valid YYYY-MM-DD date')
      .custom((value) => {
        const today = new Date().toISOString().slice(0, 10);
        if (value > today) {
          throw new Error('Activity date cannot be in the future');
        }
        return true;
      }),
    body('location')
      .trim()
      .notEmpty()
      .withMessage('Location is required')
      .isLength({ min: 2, max: 180 })
      .withMessage('Location must be between 2 and 180 characters'),
  ],
  cleanupOnValidationError,
  createActivity
);

export default router;
