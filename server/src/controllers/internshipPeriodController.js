import { success } from '../utils/apiResponse.js';
import * as internshipPeriodService from '../services/internshipPeriodService.js';

/**
 * GET /api/v1/internship-periods
 * List all internship periods with optional filters
 */
export async function list(req, res, next) {
  try {
    const { includeArchived = 'false' } = req.query;
    
    const periods = await internshipPeriodService.list({
      includeArchived: includeArchived === 'true'
    });

    return success(res, {
      message: 'Internship periods retrieved',
      data: periods,
      total: periods.length
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/v1/internship-periods/current
 * Get the current active internship period
 */
export async function getCurrent(req, res, next) {
  try {
    const currentPeriod = await internshipPeriodService.getCurrent();
    
    if (!currentPeriod) {
      const error = new Error('No active internship period found');
      error.status = 404;
      error.code = 'NO_ACTIVE_PERIOD';
      return next(error);
    }

    return success(res, {
      message: 'Current period retrieved',
      data: currentPeriod
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/v1/internship-periods/:id
 * Get a specific internship period by ID
 */
export async function getById(req, res, next) {
  try {
    const { id } = req.params;
    
    const period = await internshipPeriodService.getById(id);
    
    if (!period) {
      const error = new Error('Internship period not found');
      error.status = 404;
      error.code = 'NOT_FOUND';
      return next(error);
    }

    return success(res, {
      message: 'Period retrieved',
      data: period
    });
  } catch (err) {
    return next(err);
  }
}
