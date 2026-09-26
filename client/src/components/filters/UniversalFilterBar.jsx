import { useState } from 'react';
import { Select } from '../ui/Form';
import Button from '../ui/Button';
import Badge from '../ui/Badge';

/**
 * Universal Filter Bar Component
 * Used across all list pages with smart defaults
 */
export default function UniversalFilterBar({
  filters,
  setFilter,
  clearFilter,
  resetFilters,
  hasActiveFilters,
  periods = [],
  academicYears = [],
  departments = [],
  statusOptions = [],
  children, // Additional page-specific filters
  showPeriodFilter = true,
  showAcademicYearFilter = true,
  showDepartmentFilter = true,
  showSeasonFilter = true,
  showPlacementStatusFilter = false,
  loading = false
}) {
  const [showMoreFilters, setShowMoreFilters] = useState(false);

  // Check if viewing archived data
  const isViewingArchived = showAcademicYearFilter && filters.academicYear && filters.academicYear !== 'current';
  const isViewingAllData = showPeriodFilter && filters.period === 'all';

  // Get current active period
  const currentPeriod = periods.find(p => p.isActive);

  return (
    <div className="mb-6">
      {/* Primary Filters - Always Visible */}
      <div className="flex gap-3 items-center flex-wrap mb-3">
        {/* Internship Period - MOST IMPORTANT */}
        {showPeriodFilter && (
          <Select
            label="Internship Period"
            value={filters.period || 'current'}
            onChange={(e) => setFilter('period', e.target.value)}
            className="w-64"
            disabled={loading}
          >
            <optgroup label="Current Active Period">
              <option value="current">
                {currentPeriod?.periodLabel || 'Current Period'}
              </option>
            </optgroup>

            {periods.length > 0 && (
              <>
                <optgroup label="All Periods - 2024">
                  {periods
                    .filter(p => p.periodCode.startsWith('2024'))
                    .map(p => (
                      <option key={p.id} value={p.id}>
                        {p.periodLabel} {p.isArchived && '(archived)'}
                      </option>
                    ))}
                </optgroup>

                <optgroup label="All Periods - 2025">
                  {periods
                    .filter(p => p.periodCode.startsWith('2025'))
                    .map(p => (
                      <option key={p.id} value={p.id}>
                        {p.periodLabel} {p.isArchived && '(archived)'}
                      </option>
                    ))}
                </optgroup>
              </>
            )}

            <option value="all">⚠️ All Periods (Slow)</option>
          </Select>
        )}

        {/* Academic Year */}
        {showAcademicYearFilter && (
          <Select
            label="Academic Year"
            value={filters.academicYear || 'current'}
            onChange={(e) => setFilter('academicYear', e.target.value)}
            className="w-48"
            disabled={loading}
          >
            <option value="current">Current Year</option>
            {academicYears.map(ay => (
              <option key={ay.id} value={ay.id}>
                {ay.name} {!ay.isActive && '(archived)'}
              </option>
            ))}
            <option value="all">All Years (⚠️ Slow)</option>
          </Select>
        )}

        {/* Department */}
        {showDepartmentFilter && departments.length > 0 && (
          <Select
            label="Department"
            value={filters.department || ''}
            onChange={(e) => setFilter('department', e.target.value)}
            className="w-52"
            disabled={loading}
          >
            <option value="">All Departments</option>
            {departments.map(dept => (
              <option key={dept.id} value={dept.id}>
                {dept.name}
              </option>
            ))}
          </Select>
        )}

        {/* Season */}
        {showSeasonFilter && (
          <Select
            label="Season"
            value={filters.season || ''}
            onChange={(e) => setFilter('season', e.target.value)}
            className="w-40"
            disabled={loading}
          >
            <option value="">All Seasons</option>
            <option value="summer">Summer</option>
            <option value="fall">Fall</option>
            <option value="spring">Spring</option>
          </Select>
        )}

        {/* Placement Status */}
        {showPlacementStatusFilter && (
          <Select
            label="Placement Status"
            value={filters.placementStatus || 'active'}
            onChange={(e) => setFilter('placementStatus', e.target.value)}
            className="w-40"
            disabled={loading}
          >
            <option value="active">Active Only</option>
            <option value="completed">Completed</option>
            <option value="all">All Statuses</option>
          </Select>
        )}

        {/* Report/Item Status */}
        {statusOptions && statusOptions.length > 0 && (
          <Select
            label="Status"
            value={filters.status || ''}
            onChange={(e) => setFilter('status', e.target.value)}
            className="w-40"
            disabled={loading}
          >
            <option value="">All Statuses</option>
            {statusOptions.map(s => (
              <option key={s.value} value={s.value}>
                {s.label} {s.count !== undefined && `(${s.count})`}
              </option>
            ))}
          </Select>
        )}

        {/* Reset Button */}
        <Button
          variant="ghost"
          size="sm"
          onClick={resetFilters}
          disabled={!hasActiveFilters || loading}
          className="ml-auto"
        >
          Reset Filters
        </Button>
      </div>

      {/* Warning when viewing archived data */}
      {isViewingArchived && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg px-4 py-3 mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-amber-600">⚠️</span>
            <span className="text-sm text-amber-800">
              You are viewing archived data. Results may be slower.
            </span>
          </div>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              setFilter('period', 'current');
              setFilter('academicYear', 'current');
            }}
          >
            Switch to Current Period
          </Button>
        </div>
      )}

      {/* Warning when viewing ALL data */}
      {isViewingAllData && (
        <div className="bg-red-50 border border-red-200 rounded-lg px-4 py-3 mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-red-600">🚨</span>
            <span className="text-sm text-red-800">
              <strong>WARNING:</strong> Viewing all periods may be very slow. This could load thousands of records.
            </span>
          </div>
          <Button
            size="sm"
            variant="danger"
            onClick={() => setFilter('period', 'current')}
          >
            Filter to Current Period
          </Button>
        </div>
      )}

      {/* Secondary Filters - Collapsible */}
      {children && (
        <div className="border-t pt-3">
          <button
            type="button"
            onClick={() => setShowMoreFilters(!showMoreFilters)}
            className="text-sm text-slate-600 hover:text-slate-900 flex items-center gap-2 mb-3"
          >
            <span>{showMoreFilters ? '▼' : '▶'}</span>
            <span>More Filters</span>
          </button>

          {showMoreFilters && (
            <div className="flex gap-3 items-center flex-wrap">
              {children}
            </div>
          )}
        </div>
      )}

      {/* Active Filter Summary */}
      {hasActiveFilters && (
        <div className="flex gap-2 mt-3 flex-wrap items-center">
          <span className="text-sm text-slate-600">Active filters:</span>
          
          {showPeriodFilter && filters.period && filters.period !== 'current' && (
            <Badge onRemove={() => clearFilter('period')}>
              Period: {periods.find(p => p.id === filters.period)?.periodLabel || filters.period}
            </Badge>
          )}
          
          {filters.department && (
            <Badge onRemove={() => clearFilter('department')}>
              Department: {departments.find(d => d.id === filters.department)?.name || 'Selected'}
            </Badge>
          )}
          
          {showSeasonFilter && filters.season && (
            <Badge onRemove={() => clearFilter('season')}>
              Season: {filters.season}
            </Badge>
          )}
          
          {filters.status && (
            <Badge onRemove={() => clearFilter('status')}>
              Status: {filters.status}
            </Badge>
          )}
          
          {filters.organization && (
            <Badge onRemove={() => clearFilter('organization')}>
              Organization
            </Badge>
          )}
          
          {filters.showOverdue && (
            <Badge onRemove={() => setFilter('showOverdue', false)}>
              Overdue Only
            </Badge>
          )}
          
          {filters.dateFrom && filters.dateTo && (
            <Badge onRemove={() => {
              clearFilter('dateFrom');
              clearFilter('dateTo');
            }}>
              Date Range: {filters.dateFrom} to {filters.dateTo}
            </Badge>
          )}
        </div>
      )}
    </div>
  );
}
