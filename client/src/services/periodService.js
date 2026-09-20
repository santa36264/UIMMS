import api from './api';

/**
 * Service for managing internship periods and academic years
 */

// Get all internship periods
export async function listInternshipPeriods(params = {}) {
  const response = await api.get('/internship-periods', { params });
  return response.data;
}

// Get current active period
export async function getCurrentPeriod() {
  const response = await api.get('/internship-periods/current');
  return response.data;
}

// Get all academic years
export async function listAcademicYears(params = {}) {
  const response = await api.get('/academic-years', { params });
  return response.data;
}

// Get current academic year
export async function getCurrentAcademicYear() {
  const response = await api.get('/academic-years/current');
  return response.data;
}

// Helper: Get filter options for UI
export async function getFilterOptions() {
  try {
    const [periodsRes, academicYearsRes] = await Promise.all([
      listInternshipPeriods({ includeArchived: true }),
      listAcademicYears()
    ]);

    return {
      periods: periodsRes.data || periodsRes || [],
      academicYears: academicYearsRes.data || academicYearsRes || []
    };
  } catch (error) {
    console.error('Error fetching filter options:', error);
    return {
      periods: [],
      academicYears: []
    };
  }
}
