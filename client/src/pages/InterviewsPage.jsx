import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, List, Plus, Video, MapPin } from 'lucide-react';
import api, { getErrorMessage } from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { INTERVIEW_ROUNDS, INTERVIEW_STATUSES, formatDateTime, formatTime } from '../utils/formatters';
import Badge from '../components/ui/Badge';
import EmptyState from '../components/ui/EmptyState';
import Pagination from '../components/ui/Pagination';
import { TableSkeleton } from '../components/ui/Skeleton';

export default function InterviewsPage() {
  const { user } = useAuth();
  const toast = useToast();
  const isHrOrAdmin = ['admin', 'hr'].includes(user?.role);

  const [viewMode, setViewMode] = useState('list');
  const [interviews, setInterviews] = useState([]);
  const [interviewers, setInterviewers] = useState([]);
  const [filters, setFilters] = useState({ date: '', interviewer: '', status: '', round: '', upcoming: '' });
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  const [calMonth, setCalMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });

  useEffect(() => {
    if (['admin', 'hr', 'manager'].includes(user?.role)) {
      api
        .get('/users', { params: { isActive: 'true' } })
        .then((res) => setInterviewers(res.data.users || []))
        .catch(() => {});
    }
  }, [user?.role]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const params = { page: viewMode === 'calendar' ? 1 : page, limit: viewMode === 'calendar' ? 100 : 15 };
        if (viewMode === 'calendar') {
          const monthStart = new Date(calMonth.getFullYear(), calMonth.getMonth(), 1);
          const monthEnd = new Date(calMonth.getFullYear(), calMonth.getMonth() + 1, 0, 23, 59, 59, 999);
          params.dateFrom = monthStart.toISOString();
          params.dateTo = monthEnd.toISOString();
        } else if (filters.date) {
          params.date = filters.date;
        }
        if (filters.interviewer) params.interviewer = filters.interviewer;
        if (filters.status) params.status = filters.status;
        if (filters.round) params.round = filters.round;
        if (filters.upcoming === 'true') params.upcoming = 'true';

        const { data } = await api.get('/interviews', { params });
        if (!active) return;
        setInterviews(data.interviews || []);
        setPages(data.pages || 1);
        setTotal(data.total || 0);
      } catch (err) {
        if (active) toast.error(getErrorMessage(err, 'Failed to load interviews'));
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [page, filters, viewMode, calMonth]);

  const updateFilter = (key, value) => {
    setPage(1);
    setFilters((f) => ({ ...f, [key]: value }));
  };

  const calendarCells = useMemo(() => {
    const year = calMonth.getFullYear();
    const month = calMonth.getMonth();
    const firstDayOfWeek = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const byDate = new Map();
    for (const iv of interviews) {
      const d = new Date(iv.startTime);
      const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
      if (!byDate.has(key)) byDate.set(key, []);
      byDate.get(key).push(iv);
    }

    const cells = [];
    for (let i = 0; i < firstDayOfWeek; i += 1) {
      cells.push({ empty: true, key: `empty-${i}` });
    }
    for (let day = 1; day <= daysInMonth; day += 1) {
      const key = `${year}-${month}-${day}`;
      cells.push({ empty: false, day, key, items: byDate.get(key) || [] });
    }
    return cells;
  }, [calMonth, interviews]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1">
          <button
            type="button"
            onClick={() => setViewMode('list')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
              viewMode === 'list' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <List className="h-3.5 w-3.5" />
            List View
          </button>
          <button
            type="button"
            onClick={() => setViewMode('calendar')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
              viewMode === 'calendar' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <CalendarIcon className="h-3.5 w-3.5" />
            Calendar View
          </button>
        </div>

        {isHrOrAdmin && (
          <Link to="/interviews/schedule" className="btn-primary">
            <Plus className="h-4 w-4" />
            Schedule Interview
          </Link>
        )}
      </div>

      {/* Filters */}
      <div className="card p-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {viewMode === 'list' && (
          <input
            type="date"
            value={filters.date}
            onChange={(e) => updateFilter('date', e.target.value)}
            className="input-field"
          />
        )}
        {user?.role !== 'interviewer' && (
          <select
            value={filters.interviewer}
            onChange={(e) => updateFilter('interviewer', e.target.value)}
            className="input-field"
          >
            <option value="">All Interviewers</option>
            {interviewers.map((u) => (
              <option key={u._id} value={u._id}>
                {u.name} ({u.role})
              </option>
            ))}
          </select>
        )}
        <select value={filters.status} onChange={(e) => updateFilter('status', e.target.value)} className="input-field">
          <option value="">All Statuses</option>
          {INTERVIEW_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <select value={filters.round} onChange={(e) => updateFilter('round', e.target.value)} className="input-field">
          <option value="">All Rounds</option>
          {INTERVIEW_ROUNDS.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
        <select value={filters.upcoming} onChange={(e) => updateFilter('upcoming', e.target.value)} className="input-field">
          <option value="">All Time</option>
          <option value="true">Upcoming Only</option>
        </select>
      </div>

      {viewMode === 'calendar' ? (
        <div className="card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">
              {calMonth.toLocaleString('en-US', { month: 'long', year: 'numeric' })}
            </h2>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setCalMonth((m) => new Date(m.getFullYear(), m.getMonth() - 1, 1))}
                className="btn-secondary px-2.5 py-1.5"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  const now = new Date();
                  setCalMonth(new Date(now.getFullYear(), now.getMonth(), 1));
                }}
                className="btn-secondary px-3 py-1.5 text-xs"
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => setCalMonth((m) => new Date(m.getFullYear(), m.getMonth() + 1, 1))}
                className="btn-secondary px-2.5 py-1.5"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-px bg-slate-200 rounded-xl overflow-hidden border border-slate-200">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
              <div key={d} className="bg-slate-50 py-2 text-center text-[11px] font-semibold text-slate-500">
                {d}
              </div>
            ))}
            {calendarCells.map((cell) => (
              <div key={cell.key} className="min-h-[100px] bg-white p-2">
                {!cell.empty && (
                  <>
                    <span className="text-xs font-semibold text-slate-500">{cell.day}</span>
                    <div className="mt-1 space-y-1">
                      {cell.items.map((iv) => (
                        <Link
                          key={iv._id}
                          to={`/interviews/${iv._id}`}
                          className={`block rounded px-1.5 py-1 text-[10px] font-medium truncate transition ${
                            iv.status === 'Cancelled'
                              ? 'bg-slate-100 text-slate-400 line-through'
                              : iv.status === 'Completed'
                                ? 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                                : 'bg-indigo-50 text-indigo-800 hover:bg-indigo-100'
                          }`}
                        >
                          {formatTime(iv.startTime)} · {iv.candidate?.name}
                        </Link>
                      ))}
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>
        </div>
      ) : loading ? (
        <TableSkeleton rows={5} cols={6} />
      ) : interviews.length === 0 ? (
        <EmptyState
          icon={CalendarIcon}
          title="No interviews found"
          description="Adjust your filters or schedule a new interview."
          action={
            isHrOrAdmin && (
              <Link to="/interviews/schedule" className="btn-primary">
                <Plus className="h-4 w-4" />
                Schedule Interview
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
                  <th className="px-5 py-3">Candidate & Job</th>
                  <th className="px-4 py-3">Round</th>
                  <th className="px-4 py-3">Interviewer</th>
                  <th className="px-4 py-3">Date & Time</th>
                  <th className="px-4 py-3">Mode</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {interviews.map((iv) => (
                  <tr key={iv._id} className="hover:bg-slate-50/60">
                    <td className="px-5 py-3.5">
                      <Link to={`/candidates/${iv.candidate?._id}`} className="font-semibold text-slate-900 hover:text-indigo-600">
                        {iv.candidate?.name}
                      </Link>
                      <p className="text-xs text-slate-500">{iv.job?.title}</p>
                    </td>
                    <td className="px-4 py-3.5 text-xs font-medium text-slate-700">{iv.round}</td>
                    <td className="px-4 py-3.5 text-xs text-slate-600">{iv.interviewer?.name}</td>
                    <td className="px-4 py-3.5 text-xs text-slate-700">
                      <p>{formatDateTime(iv.startTime)}</p>
                      <p className="text-[11px] text-slate-400">until {formatTime(iv.endTime)}</p>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600">
                      <span className="inline-flex items-center gap-1">
                        {iv.mode === 'Online' ? <Video className="h-3.5 w-3.5 text-indigo-500" /> : <MapPin className="h-3.5 w-3.5 text-slate-500" />}
                        {iv.mode}
                      </span>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-1.5">
                        <Badge value={iv.status} />
                        {iv.feedbackSubmitted && (
                          <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700">
                            Feedback
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <Link to={`/interviews/${iv._id}`} className="btn-secondary px-3 py-1 text-xs">
                        Details
                      </Link>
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
