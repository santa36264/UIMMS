import getPrisma from '../config/db.js';

/**
 * Catalog service (Master Fixation).
 * Read-only reference data (departments / academic years / semesters) used by
 * option selectors and filters across the UI. No write routes are exposed.
 */

export async function listDepartments({ isActive } = {}) {
  const prisma = getPrisma();
  return prisma.department.findMany({
    where: isActive === undefined ? {} : { isActive },
    orderBy: { name: 'asc' },
    select: { id: true, name: true, code: true, isActive: true },
  });
}

export async function listAcademicYears({ isActive } = {}) {
  const prisma = getPrisma();
  return prisma.academicYear.findMany({
    where: isActive === undefined ? {} : { isActive },
    orderBy: { startDate: 'desc' },
    select: { id: true, name: true, startDate: true, endDate: true, isActive: true },
  });
}

export async function listSemesters({ isActive } = {}) {
  const prisma = getPrisma();
  return prisma.semester.findMany({
    where: isActive === undefined ? {} : { isActive },
    orderBy: { startDate: 'desc' },
    select: {
      id: true,
      name: true,
      academicYearId: true,
      startDate: true,
      endDate: true,
      isActive: true,
      academicYear: { select: { id: true, name: true } },
    },
  });
}

export default { listDepartments, listAcademicYears, listSemesters };