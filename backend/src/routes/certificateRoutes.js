import { Router } from 'express';
import { param } from 'express-validator';
import {
  downloadCertificate,
  listMyCertificates,
  verifyCertificate,
} from '../controllers/certificateController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import validateRequest from '../middleware/validateRequest.js';

const router = Router();

// Public endpoint (no authentication required)
router.get(
  '/verify/:certificateId',
  [
    param('certificateId')
      .trim()
      .matches(/^[a-zA-Z0-9-_]{1,64}$/)
      .withMessage('Invalid certificate ID format'),
  ],
  validateRequest,
  verifyCertificate
);

router.get('/my', authenticate, listMyCertificates);

router.get(
  '/:certificateCode/download',
  authenticate,
  [
    param('certificateCode')
      .trim()
      .matches(/^[a-zA-Z0-9-_]{4,64}$/)
      .withMessage('Invalid certificateCode format'),
  ],
  validateRequest,
  downloadCertificate
);

export default router;
