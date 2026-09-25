import { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuthStore } from '../stores/authStore';

/**
 * Universal filter hook for all list pages
 * Provides smart defaults based on user role and current period
 */
export default function useUniversalFilters(options = {}) {
  const {
    defaultFilters = {},
    persistInUrl = true,
    enablePeriodFilter = true,
    enableAcademicYearFilter = true,
    enableSeasonFilter = false,
    enableBatchFilter = false,
    enableDepartmentFilter = true,
  } = options;

  const user = useAuthStore(s => s.user);
  const [searchParams, setSearchParams] = useSearchParams();

  // Initialize filters from URL or defaults
  const getInitialFilters = () => {
    const filters = {};

    // Period filter (CRITICAL - always default to current active period)
    if (enablePeriodFilter) {
      filters.period = searchParams.get('period') || defaultFilters.period || 'current';
    }

    // Academic Year
    if (enableAcademicYearFilter) {
      filters.academicYear = searchParams.get('academicYear') || defaultFilters.academicYear || 'current';
    }

    // Department (default to user's department if HOD)
    if (enableDepartmentFilter) {
      filters.department = searchParams.get('department') || defaultFilters.department || '';
    }

    // Season
    if (enableSeasonFilter) {
      filters.season = searchParams.get('season') || defaultFilters.season || '';
    }

    // Batch filter
    if (enableBatchFilter) {
      filters.batch = searchParams.get('batch') || defaultFilters.batch || '';
    }

    // Status
    filters.status = searchParams.get('status') || defaultFilters.status || '';

    // Placement status
    filters.placementStatus = searchParams.get('placementStatus') || defaultFilters.placementStatus || 'active';

    // Date range
    filters.dateFrom = searchParams.get('dateFrom') || defaultFilters.dateFrom || '';
    filters.dateTo = searchParams.get('dateTo') || defaultFilters.dateTo || '';

    // Organization
    filters.organization = searchParams.get('organization') || defaultFilters.organization || '';

    // Supervisor
    filters.companySupervisor = searchParams.get('companySupervisor') || defaultFilters.companySupervisor || '';
    filters.academicSupervisor = searchParams.get('academicSupervisor') || defaultFilters.academicSupervisor || '';

    // Week number
    filters.weekNumber = searchParams.get('weekNumber') || defaultFilters.weekNumber || '';

    // Special flags
    filters.showOverdue = searchParams.get('showOverdue') === 'true' || defaultFilters.showOverdue || false;
    filters.showReturned = searchParams.get('showReturned') === 'true' || defaultFilters.showReturned || false;
    filters.includeArchived = searchParams.get('includeArchived') === 'true' || defaultFilters.includeArchived || false;

    return filters;
  };

  const [filters, setFilters] = useState(getInitialFilters);

  // Update URL when filters change
  useEffect(() => {
    if (!persistInUrl) return;

    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value && value !== '' && value !== 'current' && value !== false) {
        params.set(key, value.toString());
      }
    });

    setSearchParams(params, { replace: true });
  }, [filters, persistInUrl, setSearchParams]);

  // Update a single filter
  const setFilter = useCallback((key, value) => {
    setFilters(prev => ({ ...prev, [key]: value }));
  }, []);

  // Update multiple filters at once
  const setMultipleFilters = useCallback((updates) => {
    setFilters(prev => ({ ...prev, ...updates }));
  }, []);

  // Clear a single filter
  const clearFilter = useCallback((key) => {
    setFilters(prev => {
      const newFilters = { ...prev };
      delete newFilters[key];
      return newFilters;
    });
  }, []);

  // Reset all filters to defaults
  const resetFilters = useCallback(() => {
    setFilters(getInitialFilters());
  }, []);

  // Apply quick filter (e.g., "overdue", "submitted-today")
  const applyQuickFilter = useCallback((filterType) => {
    const today = new Date().toISOString().split('T')[0];

    switch (filterType) {
      case 'overdue':
        setMultipleFilters({
          showOverdue: true,
          status: 'SUBMITTED'
        });
        break;
      case 'submitted-today':
        setMultipleFilters({
          dateFrom: today,
          dateTo: today,
          status: 'SUBMITTED'
        });
        break;
      case 'returned-not-revised':
        setMultipleFilters({
          status: 'RETURNED',
          showReturned: true
        });
        break;
      case 'current-period':
        setMultipleFilters({
          period: 'current',
          includeArchived: false
        });
        break;
      default:
        break;
    }
  }, [setMultipleFilters]);

  // Switch to current period
  const switchToCurrentPeriod = useCallback(() => {
    setFilter('period', 'current');
    setFilter('includeArchived', false);
  }, [setFilter]);

  // Check if any filters are active
  const hasActiveFilters = Object.entries(filters).some(([key, value]) => {
    if (key === 'period' && value === 'current') return false;
    if (key === 'academicYear' && value === 'current') return false;
    if (key === 'placementStatus' && value === 'active') return false;
    if (!value || value === '' || value === false) return false;
    return true;
  });

  // Get filter count for display
  const activeFilterCount = Object.entries(filters).filter(([key, value]) => {
    if (key === 'period' && value === 'current') return false;
    if (key === 'academicYear' && value === 'current') return false;
    if (key === 'placementStatus' && value === 'active') return false;
    if (!value || value === '' || value === false) return false;
    return true;
  }).length;

  return {
    filters,
    setFilter,
    setMultipleFilters,
    clearFilter,
    resetFilters,
    applyQuickFilt