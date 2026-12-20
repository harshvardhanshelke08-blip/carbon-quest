import { Router } from 'express';
import { body } from 'express-validator';
import { login, me, register, updateWallet } from '../controllers/authController.js';
import validateRequest from '../middleware/validateRequest.js';
import { authenticate } from '../middleware/authMiddleware.js';

const router = Router();

router.post(
  '/register',
  [
    body('fullName')
      .trim()
      .notEmpty()
      .withMessage('fullName is required')
      .isLength({ min: 2, max: 120 })
      .withMessage('fullName must be between 2 and 120 characters'),
    body('email')
      .trim()
      .notEmpty()
      .withMessage('email is required')
      .isEmail()
      .withMessage('Provide a valid email address'),
    body('password')
      .isString()
      .isLength({ min: 8, max: 128 })
      .withMessage('password must be between 8 and 128 characters'),
    body('walletAddress')
      .optional({ values: 'falsy' })
      .trim()
      .matches(/^0x[a-fA-F0-9]{40}$/)
      .withMessage('walletAddress must be a valid 42-character Ethereum address'),
  ],
  validateRequest,
  register
);

router.post(
  '/login',
  [
    body('email')
      .trim()
      .notEmpty()
      .withMessage('email is required')
      .isEmail()
      .withMessage('Provide a valid email address'),
    body('password')
      .isString()
      .notEmpty()
      .withMessage('password is required'),
  ],
  validateRequest,
  login
);

router.get('/me', authenticate, me);

router.patch(
  '/wallet',
  authenticate,
  [
    body('walletAddress')
      .trim()
      .notEmpty()
      .withMessage('walletAddress is required')
      .matches(/^0x[a-fA-F0-9]{40}$/)
      .withMessage('walletAddress must be a valid 42-character Ethereum address'),
  ],
  validateRequest,
  updateWallet
);

export default router;
