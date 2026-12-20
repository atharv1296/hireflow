import { useEffect, useState } from 'react';
import { Search, ShieldCheck } from 'lucide-react';
import api, { getErrorMessage } from '../api/axios';
import { useToast } from '../context/ToastContext';
import { ROLE_LABELS, formatDateTime } from '../utils/formatters';
import Badge from '../components/ui/Badge';
import EmptyState from '../components/ui/EmptyState';
import Pagination from '../components/ui/Pagination';
import { TableSkeleton } from '../components/ui/Skeleton';

const ENTITY_TYPES = ['Auth', 'User', 'Job', 'Candidate', 'Interview', 'Feedback', 'Offer'];

export default function AuditLogsPage() {
  const toast = useToast();
  const [logs, setLogs] = useState([]);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [filters, setFilters] = useState({ q: '', entityType: '', dateFrom: '', dateTo: '' });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const params = { page, limit: 25 };
        if (filters.q.trim()) params.q = filters.q.trim();
        if (filters.entityType) params.entityType = filters.entityType;
        if (filters.dateFrom) params.dateFrom = filters.dateFrom;
        if (filters.dateTo) params.dateTo = filters.dateTo;

        const { data } = await api.get('/audit-logs', { params });
        if (!active) return;
        setLogs(data.logs || []);
        setPages(data.pages || 1);
        setTotal(data.total || 0);
      } catch (err) {
        if (active) toast.error(getErrorMessage(err, 'Failed to load audit logs'));
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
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
        <p className="text-xs text-slate-500">
          Immutable, read-only system audit trail recording actors, actions, and before/after changes
        </p>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-violet-50 border border-violet-200 px-3 py-1 text-xs font-medium text-violet-700">
          <ShieldCheck className="h-3.5 w-3.5" />
          Admin Only · Immutable
        </span>
      </div>

      <div className="card p-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={filters.q}
            onChange={(e) => updateFilter('q', e.target.value)}
            placeholder="Search actor, action, details..."
            className="input-field pl-9"
          />
        </div>
        <select
          value={filters.entityType}
          onChange={(e) => updateFilter('entityType', e.target.value)}
          className="input-field"
        >
          <option value="">All Entities</option>
          {ENTITY_TYPES.map((type) => (
            <option key={type} value={type}>
              {type}
            </option>
          ))}
        </select>
        <input
          type="date"
          value={filters.dateFrom}
          onChange={(e) => updateFilter('dateFrom', e.target.value)}
          className="input-field"
        />
        <input
          type="date"
          value={filters.dateTo}
          onChange={(e) => updateFilter('dateTo', e.target.value)}
          className="input-field"
        />
      </div>

      {loading ? (
        <TableSkeleton rows={6} cols={5} />
      ) : logs.length === 0 ? (
        <EmptyState
          icon={ShieldCheck}
          title="No audit events found"
          description="System actions across users, jobs, candidates, interviews, feedback, and offers will appear here."
        />
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50/80 font-medium text-slate-500">
                <tr>
                  <th className="px-5 py-3">Timestamp</th>
                  <th className="px-4 py-3">Actor</th>
                  <th className="px-4 py-3">Action & Entity</th>
                  <th className="px-4 py-3">Description</th>
                  <th className="px-4 py-3">Changes (Before → After)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.map((log) => (
                  <tr key={log._id} className="hover:bg-slate-50/60 align-top">
                    <td className="px-5 py-3.5 text-slate-500 whitespace-nowrap">{formatDateTime(log.createdAt)}</td>
                    <td className="px-4 py-3.5">
                      <p className="font-semibold text-slate-900">{log.actorName}</p>
                      <div className="mt-1">
                        <Badge value={log.actorRole} label={ROLE_LABELS[log.actorRole] || log.actorRole} />
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="inline-block rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-medium text-slate-800">
                        {log.action}
                      </span>
                      <p className="mt-1 text-[11px] text-slate-500">{log.entityType}</p>
                    </td>
                    <td className="px-4 py-3.5 text-slate-700 max-w-xs">{log.description}</td>
                    <td className="px-4 py-3.5 max-w-sm">
                      {log.previousValues || log.updatedValues ? (
                        <div className="space-y-1 text-[11px]">
                          {log.previousValues && (
                            <div className="rounded bg-rose-50/80 border border-rose-100 px-2 py-1 text-rose-800 font-mono break-all">
                              - {JSON.stringify(log.previousValues)}
                            </div>
                          )}
                          {log.updatedValues && (
                            <div className="rounded bg-emerald-50/80 border border-emerald-100 px-2 py-1 text-emerald-800 font-mono break-all">
                              + {JSON.stringify(log.updatedValues)}
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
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
