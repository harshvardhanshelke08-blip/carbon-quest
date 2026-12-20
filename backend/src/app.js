import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { corsOptions } from './config/corsConfig.js';
import { env } from './config/env.js';
import apiRoutes from './routes/index.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';

const app = express();
app.set('trust proxy', 1);

// Security headers and CORS (allow cross-origin image loading for uploaded previews)
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);
app.use(cors(corsOptions));

// Request logging in non-test environments
if (env.nodeEnv !== 'test') {
  app.use(morgan('dev'));
}

// Body parsers with payload size limits
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

// API routes
app.use('/api', apiRoutes);

// 404 and central error handling
app.use(notFoundHandler);
app.use(errorHandler);

export default app;
