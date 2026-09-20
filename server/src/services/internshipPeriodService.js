import getPrisma from '../config/db.js';

/**
 * Service for managing internship periods
 */

/**
 * List all internship periods
 * @param {Object} options - Filter options
 * @param {boolean} options.includeArchived - Include archived periods
 * @returns {Promise<Array>} List of periods
 */
export async function list(options = {}) {
  const { includeArchived = false } = options;
  const prisma = getPrisma();

  const where = {};
  
  // Exclude archived periods by default
  if (!includeArchived) {
    where.isArchived = false;
  }

  const periods = await prisma.internshipPeriod.findMany({
    where,
    include: {
      academicYear: {
        select: {
          id: true,
          name: true,
          isActive: true
        }
      }
    },
    orderBy: [
      { startDate: 'desc' }
    ]
  });

  return periods;
}

/**
 * Get current active internship period
 * @returns {Promise<Object|null>} Current active period or null
 */
export async function getCurrent() {
  const prisma = getPrisma();

  const currentPeriod = await prisma.internshipPeriod.findFirst({
    where: {
      isActive: true,
      isArchived: false
    },
    include: {
      academicYear: {
        select: {
          id: true,
          name: true,
          isActive: true
        }
      }
    }
  });

  return currentPeriod;
}

/**
 * Get internship period by ID
 * @param {string} id - Period ID
 * @returns {Promise<Object|null>} Period or null
 */
export async function getById(id) {
  const prisma = getPrisma();

  const period = await prisma.internshipPeriod.findUnique({
    where: { id },
    include: {
      academicYear: {
        select: {
          id: true,
          name: true,
          isActive: true
        }
      }
    }
  });

  return period;
}

/**
 * Helper: Resolve period filter
 * Converts 'current' to actual period ID
 * @param {string} periodFilter - 'current', period ID, or 'all'
 * @returns {Promise<string|null>} Period ID or null for 'all'
 */
export async function resolvePeriodFilter(periodFilter) {
  if (!periodFilter || periodFilter === 'all') {
    return null; // No filter
  }

  if (periodFilter === 'current') {
    const currentPeriod = await getCurrent();
    return currentPeriod?.id || null;
  }

  // Assume it's a period ID
  return periodFilter;
}
