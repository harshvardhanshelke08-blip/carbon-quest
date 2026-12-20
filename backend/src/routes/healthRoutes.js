import { Router } from 'express';
import { body } from 'express-validator';
import { getHealth, validateSamplePayload } from '../controllers/healthController.js';
import validateRequest from '../middleware/validateRequest.js';

const router = Router();

router.get('/', getHealth);

router.post(
  '/validate-sample',
  [
    body('title')
      .trim()
      .notEmpty()
      .withMessage('title is required')
      .isLength({ min: 3, max: 120 })
      .withMessage('title must be between 3 and 120 characters'),
    body('category')
      .trim()
      .notEmpty()
      .withMessage('category is required'),
  ],
  validateRequest,
  validateSamplePayload
);

export default router;
