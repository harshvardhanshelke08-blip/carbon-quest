import AppError from '../utils/AppError.js';
import { env } from '../config/env.js';

export function notFoundHandler(req, _res, next) {
  next(new AppError(`Route not found: ${req.method} ${req.originalUrl}`, 404));
}

export function errorHandler(err, _req, res, _next) {
  let statusCode = err.statusCode || 500;
  let message = err.message || 'Internal server error';
  let details = err.details || null;

  // Handle malformed JSON request bodies cleanly as 400 Bad Request
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    statusCode = 400;
    message = 'Malformed JSON in request body';
  }

  if (statusCode >= 500 && env.nodeEnv === 'production') {
    message = 'Internal server error';
    details = null;
  }

  const payload = {
    success: false,
    error: {
      message,
      statusCode,
      ...(details ? { details } : {}),
    },
  };

  if (env.nodeEnv === 'development' && statusCode >= 500 && !err.isOperational) {
    console.error('[ERROR]', err);
  }

  res.status(statusCode).json(payload);
}
