import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Briefcase, MapPin, Plus, Search } from 'lucide-react';
import api, { getErrorMessage } from '../api/axios';
import { useAuth } from '../context/AuthContext';
import {
  JOB_STATUS_LABELS,
  JOB_TYPE_LABELS,
  formatDate,
  formatSalaryRange,
} from '../utils/formatters';
import Badge from '../components/ui/Badge';
import EmptyState from '../components/ui/EmptyState';
import Pagination from '../components/ui/Pagination';
import { TableSkeleton } from '../components/ui/Skeleton';

export default function JobsListPage() {
  const { user } = useAuth();
  const canCreate = ['admin', 'hr', 'manager'].includes(user?.role);

  const [jobs, setJobs] = useState([]);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState({ q: '', department: '', status: '', type: '' });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const loadJobs = async () => {
      setLoading(true);
      setError('');
      try {
        const params = { page, limit: 10 };
        if (filters.q.trim()) params.q = filters.q.trim();
        if (filters.department.trim()) params.department = filters.department.trim();
        if (filters.status) params.status = filters.status;
        if (filters.type) params.type = filters.type;

        const { data } = await api.get('/jobs', { params });
        if (!active) return;
        setJobs(data.jobs || []);
        setTotal(data.total || 0);
        setPages(data.pages || 1);
      } catch (err) {
        if (active) setError(getErrorMessage(err, 'Failed to fetch jobs'));
      } finally {
        if (active) setLoading(false);
      }
    };
    loadJobs();
    return () => {
      active = false;
    };
  }, [page, filters]);

  const updateFilter = (key, value) => {
    setPage(1);
    setFilters((prev) => ({ ...prev, [key]: value }));
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs text-slate-500">Manage open requisitions, approvals, and hiring capacity</p>
        </div>
        {canCreate && (
          <Link to="/jobs/new" className="btn-primary">
            <Plus className="h-4 w-4" />
            {user?.role === 'manager' ? 'Request Job' : 'Create Job'}
          </Link>
        )}
      </div>

      {/* Filters */}
      <div className="card p-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={filters.q}
            onChange={(e) => updateFilter('q', e.target.value)}
            placeholder="Search title, skills..."
            className="input-field pl-9"
          />
        </div>
        <input
          type="text"
          value={filters.department}
          onChange={(e) => updateFilter('department', e.target.value)}
          placeholder="Filter by department"
          className="input-field"
        />
        <select
          value={filters.status}
          onChange={(e) => updateFilter('status', e.target.value)}
          className="input-field"
        >
          <option value="">All Statuses</option>
          {Object.entries(JOB_STATUS_LABELS).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>
        <select
          value={filters.type}
          onChange={(e) => updateFilter('type', e.target.value)}
          className="input-field"
        >
          <option value="">All Types</option>
          {Object.entries(JOB_TYPE_LABELS).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</div>
      )}

      {loading ? (
        <TableSkeleton rows={5} cols={6} />
      ) : jobs.length === 0 ? (
        <EmptyState
          icon={Briefcase}
          title="No jobs found"
          description="Try clearing your filters or create a new job opening."
          action={
            canCreate && (
              <Link to="/jobs/new" className="btn-primary">
                <Plus className="h-4 w-4" />
                Create Job
              </Link>
            )
          }
        />
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <tr>
                  <th className="px-5 py-3">Position</th>
                  <th className="px-4 py-3">Department</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Compensation</th>
                  <th className="px-4 py-3">Filled</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Created</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {jobs.map((job) => (
                  <tr key={job._id} className="hover:bg-slate-50/70 transition">
                    <td className="px-5 py-3.5">
                      <Link to={`/jobs/${job._id}`} className="font-semibold text-slate-900 hover:text-indigo-600">
                        {job.title}
                      </Link>
                      <div className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
                        <MapPin className="h-3 w-3" />
                        {job.location}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-slate-600">{job.department}</td>
                    <td className="px-4 py-3.5 text-slate-600">{JOB_TYPE_LABELS[job.type] || job.type}</td>
                    <td className="px-4 py-3.5 text-xs text-slate-600 tabular-nums">
                      {formatSalaryRange(job.salaryMin, job.salaryMax)}
                    </td>
                    <td className="px-4 py-3.5 text-xs font-medium text-slate-700 tabular-nums">
                      {job.filled} / {job.openings}
                    </td>
                    <td className="px-4 py-3.5">
                      <Badge value={job.status} label={JOB_STATUS_LABELS[job.status] || job.status} />
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-500">{formatDate(job.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={page} pages={pages} total={total} onPageChange={setPage} />
        </div>
      )}
    </div>
  );
}
