import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';

import apiRoutes from './routes/index.js';
import corsOptions from './config/corsOptions.js';
import { notFound } from './middleware/notFound.js';
import { errorHandler } from './middleware/errorHandler.js';
import { apiLimiter } from './middleware/rateLimiter.js';
import { isProduction } from './config/env.js';
import logger from './utils/logger.js';

const app = express();

// Trust proxy when deployed behind a reverse proxy (production).
if (isProduction) {
  app.set('trust proxy', 1);
}

// Secure HTTP headers
app.use(helmet());

// Parse JSON request bodies (bounded size)
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));

// CORS (environment-based, never unrestricted for authenticated APIs)
app.use(cors(corsOptions));

// Mild global API rate limit (availability guard; values configurable via env)
app.use('/api', apiLimiter);

// Request logging
app.use(morgan(isProduction ? 'combined' : 'dev'));

// API routes under /api
app.use('/api', apiRoutes);

// Health is also available at the root for quick checks
app.get('/', (req, res) => {
  res.json({ success: true, message: 'UIMMS API is running' });
});

// 404 for unknown routes
app.use(notFound);

// Centralized error handler
app.use(errorHandler);

export default app;
