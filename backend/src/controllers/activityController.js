import { removeUploadedFile } from '../middleware/uploadMiddleware.js';
import {
  getPublicActivities,
  getUserActivities,
  retrieveEvidencePhotoByCid,
  submitGreenActivity,
} from '../services/activityService.js';

export async function createActivity(req, res, next) {
  try {
    const { title, category, description, activityDate, location } = req.body;
    const activity = await submitGreenActivity({
      userId: req.user.id,
      title,
      category,
      description,
      activityDate,
      location,
      file: req.file,
    });

    res.status(201).json({
      success: true,
      message: 'Activity submitted and photograph pinned to IPFS with PENDING status',
      data: { activity },
    });
  } catch (err) {
    await removeUploadedFile(req.file?.path);
    next(err);
  }
}

export async function listMyActivities(req, res, next) {
  try {
    const status = req.query.status ? String(req.query.status).toUpperCase() : null;
    const activities = await getUserActivities(req.user.id, status);

    res.status(200).json({
      success: true,
      data: {
        count: activities.length,
        activities,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function listActivities(req, res, next) {
  try {
    let status = req.query.status ? String(req.query.status).toUpperCase() : null;
    if (req.user?.role !== 'ADMIN') {
      if (status && status !== 'VERIFIED_ON_BLOCKCHAIN') {
        return res.status(403).json({
          success: false,
          error: {
            message: 'Forbidden: only administrators can list unverified or rejected submissions.',
            statusCode: 403,
          },
        });
      }
      status = 'VERIFIED_ON_BLOCKCHAIN';
    }
    const category = req.query.category ? String(req.query.category).trim() : null;
    const activities = await getPublicActivities({ status, category });

    return res.status(200).json({
      success: true,
      data: {
        count: activities.length,
        activities,
      },
    });
  } catch (err) {
    return next(err);
  }
}

export async function getEvidencePhoto(req, res, next) {
  try {
    const { cid } = req.params;
    const { buffer, mimeType } = await retrieveEvidencePhotoByCid(cid);

    res.setHeader('Content-Type', mimeType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.status(200).send(buffer);
  } catch (err) {
    next(err);
  }
}
