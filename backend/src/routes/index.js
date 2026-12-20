import { Router } from 'express';
import healthRoutes from './healthRoutes.js';
import authRoutes from './authRoutes.js';
import adminRoutes from './adminRoutes.js';
import activityRoutes from './activityRoutes.js';
import certificateRoutes from './certificateRoutes.js';

const router = Router();

router.get('/', (_req, res) => {
  res.status(200).json({
    success: true,
    message: 'Carbon Quest API v1',
    endpoints: {
      health: '/api/health',
      register: 'POST /api/auth/register',
      login: 'POST /api/auth/login',
      me: 'GET /api/auth/me',
      submitActivity: 'POST /api/activities',
      myActivities: 'GET /api/activities/my',
      listActivities: 'GET /api/activities',
      myCertificates: 'GET /api/certificates/my',
      downloadCertificate: 'GET /api/certificates/:certificateCode/download',
      adminOverview: 'GET /api/admin/overview',
    },
  });
});

router.use('/health', healthRoutes);
router.use('/auth', authRoutes);
router.use('/activities', activityRoutes);
router.use('/admin', adminRoutes);
router.use('/certificates', certificateRoutes);

export default router;
