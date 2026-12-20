import { Router } from 'express';
import { body, param, query as queryValidator } from 'express-validator';
import {
  approveActivity,
  confirmBlockchain,
  getAdminActivityDetails,
  getAdminBlockchainStatus,
  getAdminOverview,
  getUserActivityHistory,
  listAdminActivities,
  listTransactions,
  markTxPending,
  prepareApproval,
  rejectActivity,
  verifyStoredTransaction,
} from '../controllers/adminController.js';
import { authenticate, authorizeRoles } from '../middleware/authMiddleware.js';
import validateRequest from '../middleware/validateRequest.js';
import {
  ACTIVITY_STATUSES,
  ALLOWED_ACTIVITY_CATEGORIES,
} from '../utils/constants.js';

const router = Router();

// All routes in adminRoutes require a valid JWT AND ADMIN role
router.use(authenticate, authorizeRoles('ADMIN'));

router.get('/overview', getAdminOverview);
router.get('/blockchain/status', getAdminBlockchainStatus);

router.get(
  '/activities',
  [
    queryValidator('status')
      .optional({ values: 'falsy' })
      .toUpperCase()
      .isIn(ACTIVITY_STATUSES)
      .withMessage(`status must be one of: ${ACTIVITY_STATUSES.join(', ')}`),
    queryValidator('category')
      .optional({ values: 'falsy' })
      .isIn(ALLOWED_ACTIVITY_CATEGORIES)
      .withMessage(`category must be one of: ${ALLOWED_ACTIVITY_CATEGORIES.join(', ')}`),
    queryValidator('search')
      .optional({ values: 'falsy' })
      .isString()
      .isLength({ max: 120 })
      .withMessage('search query cannot exceed 120 characters'),
  ],
  validateRequest,
  listAdminActivities
);

router.get(
  '/activities/:activityId',
  [param('activityId').isUUID().withMessage('activityId must be a valid UUID')],
  validateRequest,
  getAdminActivityDetails
);

router.get(
  '/users/:userId/activities',
  [param('userId').isUUID().withMessage('userId must be a valid UUID')],
  validateRequest,
  getUserActivityHistory
);

router.get(
  '/transactions',
  [
    queryValidator('status')
      .optional({ values: 'falsy' })
      .toUpperCase()
      .isIn(['PENDING', 'CONFIRMED', 'FAILED'])
      .withMessage('status must be PENDING, CONFIRMED, or FAILED'),
    queryValidator('search')
      .optional({ values: 'falsy' })
      .isString()
      .isLength({ max: 120 })
      .withMessage('search query cannot exceed 120 characters'),
  ],
  validateRequest,
  listTransactions
);

router.post(
  '/transactions/:txHash/verify',
  [
    param('txHash')
      .trim()
      .matches(/^0x[a-fA-F0-9]{64}$/)
      .withMessage('txHash must be a valid 66-character transaction hash'),
  ],
  validateRequest,
  verifyStoredTransaction
);

router.patch(
  '/activities/:activityId/approve',
  [param('activityId').isUUID().withMessage('activityId must be a valid UUID')],
  validateRequest,
  approveActivity
);

router.post(
  '/activities/:activityId/prepare-approval',
  [param('activityId').isUUID().withMessage('activityId must be a valid UUID')],
  validateRequest,
  prepareApproval
);

router.post(
  '/activities/:activityId/tx-pending',
  [
    param('activityId').isUUID().withMessage('activityId must be a valid UUID'),
    body('txHash')
      .trim()
      .matches(/^0x[a-fA-F0-9]{64}$/)
      .withMessage('txHash must be a valid 66-character transaction hash'),
  ],
  validateRequest,
  markTxPending
);

router.post(
  '/activities/:activityId/confirm-blockchain',
  [
    param('activityId').isUUID().withMessage('activityId must be a valid UUID'),
    body('txHash')
      .trim()
      .matches(/^0x[a-fA-F0-9]{64}$/)
      .withMessage('txHash must be a valid 66-character transaction hash'),
  ],
  validateRequest,
  confirmBlockchain
);

router.patch(
  '/activities/:activityId/reject',
  [
    param('activityId').isUUID().withMessage('activityId must be a valid UUID'),
    body('rejectionReason')
      .trim()
      .notEmpty()
      .withMessage('rejectionReason is required')
      .isLength({ min: 5, max: 1000 })
      .withMessage('rejectionReason must be between 5 and 1000 characters'),
  ],
  validateRequest,
  rejectActivity
);

export default router;
