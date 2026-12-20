import { RotateCcw } from 'lucide-react';
import { JOB_TYPE_LABELS } from '../../utils/formatters';

export default function JobFilters({
  department,
  onDepartmentChange,
  location,
  onLocationChange,
  type,
  onTypeChange,
  departments = [],
  locations = [],
  hasActiveFilters = false,
  onReset,
}) {
  return (
    <div className="flex flex-wrap items-center gap-2.5">
      <div>
        <label htmlFor="filter-department" className="sr-only">
          Filter by department
        </label>
        <select
          id="filter-department"
          value={department}
          onChange={(e) => onDepartmentChange(e.target.value)}
          className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-700 shadow-xs focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
        >
          <option value="">All Departments</option>
          {departments.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor="filter-location" className="sr-only">
          Filter by location
        </label>
        <select
          id="filter-location"
          value={location}
          onChange={(e) => onLocationChange(e.target.value)}
          className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-700 shadow-xs focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
        >
          <option value="">All Locations</option>
          {locations.map((loc) => (
            <option key={loc} value={loc}>
              {loc}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor="filter-employment-type" className="sr-only">
          Filter by employment type
        </label>
        <select
          id="filter-employment-type"
          value={type}
          onChange={(e) => onTypeChange(e.target.value)}
          className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-700 shadow-xs focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
        >
          <option value="">All Employment Types</option>
          {Object.entries(JOB_TYPE_LABELS).map(([val, label]) => (
            <option key={val} value={val}>
              {label}
            </option>
          ))}
        </select>
      </div>

      {hasActiveFilters && (
        <button
          type="button"
          onClick={onReset}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset
        </button>
      )}
    </div>
  );
}
