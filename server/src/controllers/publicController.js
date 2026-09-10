import { success } from '../utils/apiResponse.js';
import * as supportLetterService from '../services/supportLetterService.js';

/**
 * Public verification controller — no authentication required.
 * Rate-limited via the public rate limiter on the route.
 */

export async function verify(req, res, next) {
  try {
    const result = await supportLetterService.verifySupportLetter(
      req.params.verificationCode
    );
    return success(res, { message: 'Verification complete', data: result });
  } catch (err) {
    return next(err);
  }
}

export default { verify };
