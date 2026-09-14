import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Load environment variables from server/.env
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config();

function intOr(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

function boolOr(value, fallback) {
  if (value === undefined || value === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(String(value).toLowerCase());
}

const env = {
  NODE_ENV: process.env.NODE_ENV || 'development',
  PORT: Number(process.env.PORT) || 5000,
  FRONTEND_URL: process.env.FRONTEND_URL || 'http://localhost:5173',
  DATABASE_URL: process.env.DATABASE_URL,
  JWT: {
    ACCESS_SECRET: process.env.JWT_ACCESS_SECRET,
    REFRESH_SECRET: process.env.JWT_REFRESH_SECRET,
    ACCESS_EXPIRES_IN: process.env.JWT_ACCESS_EXPIRES_IN || '15m',
    REFRESH_EXPIRES_IN: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
  },
  // Rate limiting: CONFIGURABLE, generous by default (see security docs / rateLimiter).
  RATE_LIMIT: {
    API_WINDOW_MS: intOr(process.env.RATE_LIMIT_API_WINDOW_MS, 15 * 60 * 1000),
    API_MAX: intOr(process.env.RATE_LIMIT_API_MAX, 600),
    LOGIN_WINDOW_MS: intOr(process.env.RATE_LIMIT_LOGIN_WINDOW_MS, 15 * 60 * 1000),
    LOGIN_MAX: intOr(process.env.RATE_LIMIT_LOGIN_MAX, 20),
    REFRESH_WINDOW_MS: intOr(process.env.RATE_LIMIT_REFRESH_WINDOW_MS, 15 * 60 * 1000),
    REFRESH_MAX: intOr(process.env.RATE_LIMIT_REFRESH_MAX, 60),
    PASSWORD_WINDOW_MS: intOr(process.env.RATE_LIMIT_PASSWORD_WINDOW_MS, 15 * 60 * 1000),
    PASSWORD_MAX: intOr(process.env.RATE_LIMIT_PASSWORD_MAX, 10),
    PUBLIC_WINDOW_MS: intOr(process.env.RATE_LIMIT_PUBLIC_WINDOW_MS, 15 * 60 * 1000),
    PUBLIC_MAX: intOr(process.env.RATE_LIMIT_PUBLIC_MAX, 60),
    UPLOAD_WINDOW_MS: intOr(process.env.RATE_LIMIT_UPLOAD_WINDOW_MS, 60 * 60 * 1000),
    UPLOAD_MAX: intOr(process.env.RATE_LIMIT_UPLOAD_MAX, 30),
  },
  // Password policy: CONFIGURABLE security control (never a hard-coded academic rule).
  PASSWORD_POLICY: {
    MIN_LENGTH: intOr(process.env.PASSWORD_MIN_LENGTH, 8),
    MAX_LENGTH: intOr(process.env.PASSWORD_MAX_LENGTH, 128),
    REQUIRE_COMPLEXITY: boolOr(process.env.PASSWORD_REQUIRE_COMPLEXITY, true),
  },
  MAX_FILE_SIZE_BYTES: intOr(process.env.MAX_FILE_SIZE_BYTES, 10 * 1024 * 1024),
  // Uploaded document storage directory (outside public/web roots).
  DOCUMENTS_DIR: process.env.DOCUMENTS_DIR || path.resolve(__dirname, '../../storage/documents'),
  // Magic-link evaluation token lifetime (operational, configurable; hours).
  EVALUATION_TOKEN_TTL_HOURS: intOr(process.env.EVALUATION_TOKEN_TTL_HOURS, 168),
};

export const isProduction = env.NODE_ENV === 'production';
export const isDevelopment = env.NODE_ENV === 'development';

export default env;