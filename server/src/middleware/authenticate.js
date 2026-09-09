import { verifyAccessToken } from '../auth/token.js';
import { getPermissionsForRoles } from '../auth/permissions.js';
import getPrisma from '../config/db.js';
import AppError from '../utils/AppError.js';
import logger from '../utils/logger.js';

/**
 * Authentication middleware (centralized).
 *
 * 1. Extract the Bearer access token from the Authorization header.
 * 2. Verify signature, expiration and token type.
 * 3. Load the user (server-side) and reject inactive/missing accounts.
 * 4. Attach an authenticated context: req.auth and req.user.
 *
 * Roles are re-derived from the database server-side; the frontend is never
 * trusted for role information. Failures always return 401 without detail.
 */
export async function authenticateRequest(req, res, next) {
  let bearer;
  try {
    const header = req.headers.authorization || '';
    if (!header.startsWith('Bearer ')) {
      throw new AppError('Authentication required', { status: 401, code: 'UNAUTHORIZED' });
    }
    bearer = header.slice('Bearer '.length).trim();

    const payload = verifyAccessToken(bearer);

    const user = await getPrisma().user.findUnique({
      where: { id: payload.sub },
      select: {
        id: true,
        email: true,
        isActive: true,
        roleAssignments: { include: { role: true } },
      },
    });

    if (!user || !user.isActive) {
      throw new AppError('Account is not active', { status: 401, code: 'UNAUTHORIZED' });
    }

    const roles = user.roleAssignments.map((ra) => ra.role.role);

    req.auth = {
      userId: user.id,
      email: user.email,
      isActive: user.isActive,
      tokenJti: payload.jti,
    };

    req.user = {
      id: user.id,
      email: user.email,
      roles,
      permissions: getPermissionsForRoles(roles),
    };

    return next();
  } catch (err) {
    if (!err.isOperational) {
      logger.warn('Authentication failure', { message: err.message });
    }
    return next(err);
  }
}

export default authenticateRequest;