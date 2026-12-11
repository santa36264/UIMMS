import getPrisma from '../config/db.js';
import AppError from '../utils/AppError.js';

/**
 * Reference Number Sequencing Service (Task #3)
 *
 * Generates unique, sequential reference numbers for official documents
 * following Ethiopian university format: PREFIX/TYPE/COUNTER/YEAR
 *
 * Examples:
 *   - KIOT/UIL/001/2018  (Support Letter, Ethiopian Calendar year 2018)
 *   - KIOT/UIL/002/2018  (Next support letter same year)
 *   - KIOT/UIL/001/2019  (First letter of new year - counter resets)
 *
 * Features:
 *   - Atomic counter increment (database-level uniqueness)
 *   - Per-document-type, per-year sequencing
 *   - Configurable prefix from branding config
 *   - Thread-safe (uses database transactions)
 *   - Automatic year rollover (counter resets each year)
 */

// ============================================================
// DOCUMENT TYPES
// ============================================================

export const DocumentTypes = {
  SUPPORT_LETTER: 'SUPPORT_LETTER',
  ACCEPTANCE: 'ACCEPTANCE',
  CLEARANCE: 'CLEARANCE',
  CERTIFICATE: 'CERTIFICATE',
  TRANSCRIPT: 'TRANSCRIPT',
  RECOMMENDATION: 'RECOMMENDATION',
};

// ============================================================
// GENERATE REFERENCE NUMBER
// ============================================================

/**
 * Generate the next reference number for a document type.
 *
 * @param {string} documentType - One of DocumentTypes
 * @param {Object} options - Configuration options
 * @param {number} options.year - Year for the reference (defaults to current Ethiopian year)
 * @param {string} options.prefix - Override prefix (defaults to branding config)
 * @param {string} options.typeCode - Document type code (defaults to first 3 letters of type)
 * @param {Object} options.tx - Prisma transaction client (optional)
 * @returns {Promise<{referenceNumber: string, counter: number, year: number}>}
 */
export async function generateReferenceNumber(documentType, options = {}) {
  const prisma = options.tx ?? getPrisma();
  
  // Validate document type
  if (!Object.values(DocumentTypes).includes(documentType)) {
    throw new AppError(`Invalid document type: ${documentType}`, { status: 400, code: 'BAD_REQUEST' });
  }

  // Determine year (Ethiopian Calendar or Gregorian)
  const year = options.year ?? getCurrentEthiopianYear();
  
  // Get prefix from branding config or use override
  let prefix = options.prefix;
  if (!prefix) {
    const brandingConfig = await prisma.universityBrandingConfig.findFirst({
      where: { isActive: true },
      orderBy: { createdAt: 'desc' },
      select: { referencePrefix: true },
    });
    prefix = brandingConfig?.referencePrefix || 'REF';
  }

  // Get or create type code (e.g., UIL for University Industry Liaison)
  const typeCode = options.typeCode || getTypeCode(documentType);

  // Reuse a caller's transaction when supplied; transaction clients cannot
  // start nested transactions.
  const incrementCounter = async (tx) => {
    // Try to find existing counter for this type and year
    let counterRecord = await tx.referenceCounter.findUnique({
      where: {
        documentType_year: {
          documentType,
          year,
        },
      },
    });

    if (counterRecord) {
      // Increment existing counter
      counterRecord = await tx.referenceCounter.update({
        where: { id: counterRecord.id },
        data: {
          counter: { increment: 1 },
          lastIssuedAt: new Date(),
        },
      });
      return counterRecord.counter;
    } else {
      // Create new counter for this type and year
      counterRecord = await tx.referenceCounter.create({
        data: {
          documentType,
          year,
          counter: 1,
          prefix,
          lastIssuedAt: new Date(),
        },
      });
      return counterRecord.counter;
    }
  };
  const counter = options.tx
    ? await incrementCounter(prisma)
    : await prisma.$transaction(incrementCounter);

  // Format reference number: PREFIX/TYPE/COUNTER/YEAR
  // Example: KIOT/UIL/001/2018
  const paddedCounter = String(counter).padStart(3, '0');
  const referenceNumber = `${prefix}/${typeCode}/${paddedCounter}/${year}`;

  return {
    referenceNumber,
    counter,
    year,
    prefix,
    typeCode,
  };
}

/**
 * Get the next counter value without incrementing (preview mode)
 */
export async function peekNextReferenceNumber(documentType, options = {}) {
  const prisma = getPrisma();
  const year = options.year ?? getCurrentEthiopianYear();

  const counterRecord = await prisma.referenceCounter.findUnique({
    where: {
      documentType_year: {
        documentType,
        year,
      },
    },
  });

  const nextCounter = counterRecord ? counterRecord.counter + 1 : 1;
  
  let prefix = options.prefix;
  if (!prefix) {
    const brandingConfig = await prisma.universityBrandingConfig.findFirst({
      where: { isActive: true },
      select: { referencePrefix: true },
    });
    prefix = brandingConfig?.referencePrefix || 'REF';
  }

  const typeCode = options.typeCode || getTypeCode(documentType);
  const paddedCounter = String(nextCounter).padStart(3, '0');
  
  return `${prefix}/${typeCode}/${paddedCounter}/${year}`;
}

/**
 * Reset counter for a document type and year (admin only)
 */
export async function resetCounter(documentType, year, newValue = 1) {
  const prisma = getPrisma();
  
  const counterRecord = await prisma.referenceCounter.findUnique({
    where: {
      documentType_year: {
        documentType,
        year,
      },
    },
  });

  if (counterRecord) {
    return await prisma.referenceCounter.update({
      where: { id: counterRecord.id },
      data: { counter: newValue },
    });
  } else {
    return await prisma.referenceCounter.create({
      data: {
        documentType,
        year,
        counter: newValue,
      },
    });
  }
}

/**
 * Get counter statistics
 */
export async function getCounterStats(documentType = null, year = null) {
  const prisma = getPrisma();
  
  const where = {};
  if (documentType) where.documentType = documentType;
  if (year) where.year = year;

  const counters = await prisma.referenceCounter.findMany({
    where,
    orderBy: [
      { year: 'desc' },
      { documentType: 'asc' },
    ],
  });

  return counters;
}

// ============================================================
// HELPERS
// ============================================================

/**
 * Get default type code for a document type
 */
function getTypeCode(documentType) {
  const codes = {
    [DocumentTypes.SUPPORT_LETTER]: 'UIL',  // University Industry Liaison
    [DocumentTypes.ACCEPTANCE]: 'ACC',
    [DocumentTypes.CLEARANCE]: 'CLR',
    [DocumentTypes.CERTIFICATE]: 'CRT',
    [DocumentTypes.TRANSCRIPT]: 'TRS',
    [DocumentTypes.RECOMMENDATION]: 'REC',
  };
  return codes[documentType] || documentType.substring(0, 3).toUpperCase();
}

/**
 * Get current Ethiopian Calendar year
 * Ethiopian calendar is approximately 7-8 years behind Gregorian
 * Ethiopian New Year is around September 11 (Gregorian)
 */
function getCurrentEthiopianYear() {
  const now = new Date();
  const gregorianYear = now.getFullYear();
  const month = now.getMonth() + 1; // 1-based
  
  // Ethiopian year transitions around September
  // Before September: EC year = Gregorian - 8
  // After September: EC year = Gregorian - 7
  const ethiopianYear = month >= 9 ? gregorianYear - 7 : gregorianYear - 8;
  
  return ethiopianYear;
}

/**
 * Convert Gregorian date to Ethiopian Calendar year
 */
export function toEthiopianYear(gregorianDate) {
  const date = new Date(gregorianDate);
  const year = date.getFullYear();
  const month = date.getMonth() + 1;
  
  return month >= 9 ? year - 7 : year - 8;
}

/**
 * Get Gregorian year (for systems that don't use Ethiopian Calendar)
 */
export function getCurrentGregorianYear() {
  return new Date().getFullYear();
}

export default {
  generateReferenceNumber,
  peekNextReferenceNumber,
  resetCounter,
  getCounterStats,
  DocumentTypes,
  toEthiopianYear,
  getCurrentEthiopianYear,
  getCurrentGregorianYear,
};
