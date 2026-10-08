import { success } from '../utils/apiResponse.js';
import * as refService from '../services/referenceNumberService.js';

/**
 * Reference Number Management Controller (Task #3)
 * Admin-only endpoints for viewing and managing reference number sequences
 */

export async function getStats(req, res, next) {
  try {
    const { documentType, year } = req.query;
    const stats = await refService.getCounterStats(documentType, year ? parseInt(year) : null);
    return success(res, { data: stats });
  } catch (err) {
    return next(err);
  }
}

export async function peekNext(req, res, next) {
  try {
    const { documentType, year, prefix, typeCode } = req.query;
    const preview = await refService.peekNextReferenceNumber(documentType, {
      year: year ? parseInt(year) : undefined,
      prefix,
      typeCode,
    });
    return success(res, { data: { preview } });
  } catch (err) {
    return next(err);
  }
}

export async function resetCounter(req, res, next) {
  try {
    const { documentType, year, newValue } = req.body;
    const result = await refService.resetCounter(
      documentType,
      parseInt(year),
      newValue ? parseInt(newValue) : 1
    );
    return success(res, { 
      message: 'Counter reset successfully', 
      data: result 
    });
  } catch (err) {
    return next(err);
  }
}

export default { getStats, peekNext, resetCounter };
