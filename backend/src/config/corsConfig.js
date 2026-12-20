import AppError from '../utils/AppError.js';
import { env } from './env.js';

export const corsOptions = {
  origin(origin, callback) {
    // Allow requests without an Origin header (e.g., curl, Postman, server-to-server)
    if (!origin) {
      return callback(null, true);
    }

    if (env.allowedOrigins.includes(origin)) {
      return callback(null, true);
    }

    return callback(new AppError(`CORS policy blocked origin: ${origin}`, 403));
  },
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  credentials: true,
};
