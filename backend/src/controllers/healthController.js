import { getHealthStatus } from '../services/healthService.js';

export async function getHealth(_req, res, next) {
  try {
    const data = await getHealthStatus();
    res.status(200).json({
      success: true,
      data,
    });
  } catch (err) {
    next(err);
  }
}

export function validateSamplePayload(req, res) {
  res.status(200).json({
    success: true,
    message: 'Validation middleware passed',
    data: {
      title: req.body.title,
      category: req.body.category,
    },
  });
}
