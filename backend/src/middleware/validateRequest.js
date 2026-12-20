import { validationResult } from 'express-validator';
import AppError from '../utils/AppError.js';

export default function validateRequest(req, _res, next) {
  const errors = validationResult(req);
  if (errors.isEmpty()) {
    return next();
  }

  const formattedErrors = errors.array().map((err) => ({
    field: err.path,
    message: err.msg,
  }));

  return next(new AppError('Request validation failed', 400, formattedErrors));
}
