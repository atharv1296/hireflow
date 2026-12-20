import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Mail, MessageSquare, RotateCcw, Search } from 'lucide-react';
import { getErrorMessage } from '../api/axios';
import { getContactInquiries, updateInquiryStatus } from '../api/applications';
import { useToast } from '../context/ToastContext';
import { formatDateTime } from '../utils/formatters';
import EmptyState from '../components/ui/EmptyState';
import Pagination from '../components/ui/Pagination';
import { TableSkeleton } from '../components/ui/Skeleton';

export default function InquiriesPage() {
  const toast = useToast();
  const [inquiries, setInquiries] = useState([]);
  const [total, setTotal] = useState(0);
  const [newCount, setNewCount] = useState(0);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);

  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [updatingId, setUpdatingId] = useState('');

  const fetchInquiries = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const params = { page, limit: 15 };
      if (q.trim()) params.q = q.trim();
      if (statusFilter) params.status = statusFilter;

      const { data } = await getContactInquiries(params);
      setInquiries(data?.inquiries || []);
      setTotal(data?.total ?? 0);
      setNewCount(data?.newCount ?? 0);
      setPages(data?.pages ?? 1);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [page, q, statusFilter]);

  useEffect(() => {
    fetchInquiries();
  }, [fetchInquiries]);

  const handleToggleStatus = async (inquiry) => {
    const nextStatus = inquiry.status === 'New' ? 'Reviewed' : 'New';
    try {
      setUpdatingId(inquiry._id);
      await updateInquiryStatus(inquiry._id, nextStatus);
      toast.success(`Inquiry marked as ${nextStatus}`);
      await fetchInquiries();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setUpdatingId('');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Contact Enquiries</h2>
          <p className="text-xs text-slate-500">
            Messages submitted via the public HireFlow Contact Us portal ({newCount} awaiting review)
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">
            {newCount} New
          </span>
          <span className="inline-flex items-center rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-600">
            {total} Matching
          </span>
        </div>
      </div>

      {/* Filters */}
      <div className="card p-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
            placeholder="Search by sender name, email, subject, or message..."
            className="input-field pl-9"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="input-field sm:w-44"
          aria-label="Filter enquiries by status"
        >
          <option value="">All Statuses</option>
          <option value="New">New</option>
          <option value="Reviewed">Reviewed</option>
        </select>
      </div>

      {/* List */}
      {loading ? (
        <TableSkeleton rows={5} cols={4} />
      ) : error ? (
        <div className="card p-6 text-center space-y-3">
          <p className="text-sm font-medium text-rose-600">{error}</p>
          <button type="button" onClick={fetchInquiries} className="btn-secondary text-xs">
            Retry
          </button>
        </div>
      ) : inquiries.length === 0 ? (
        <EmptyState
          icon={MessageSquare}
          title="No contact enquiries found"
          description={
            q || statusFilter
              ? 'Try clearing your search or status filter.'
              : 'Public inquiries submitted from /contact will appear here for HR and Admin review.'
          }
        />
      ) : (
        <div className="space-y-4">
          {inquiries.map((inq) => {
            const isNew = inq.status === 'New';
            return (
              <div key={inq._id} className="card p-5 space-y-3">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                          isNew
                            ? 'border-blue-200 bg-blue-50 text-blue-700'
                            : 'border-emerald-200 bg-emerald-50 text-emerald-700'
                        }`}
                      >
                        {inq.status}
                      </span>
                      <h3 className="text-sm font-bold text-slate-900">{inq.subject}</h3>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                      <span className="font-medium text-slate-700">{inq.name}</span>
                      <a
                        href={`mailto:${inq.email}`}
                        className="inline-flex items-center gap-1 text-blue-600 hover:underline"
                      >
                        <Mail className="h-3 w-3" />
                        {inq.email}
                      </a>
                      <span>Submitted {formatDateTime(inq.createdAt)}</span>
                    </div>
                  </div>

                  <div className="shrink-0">
                    <button
                      type="button"
                      disabled={updatingId === inq._id}
                      onClick={() => handleToggleStatus(inq)}
                      className={isNew ? 'btn-primary text-xs' : 'btn-secondary text-xs'}
                    >
                      {isNew ? (
                        <>
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          {updatingId === inq._id ? 'Saving...' : 'Mark Reviewed'}
                        </>
                      ) : (
                        <>
                          <RotateCcw className="h-3.5 w-3.5" />
                          {updatingId === inq._id ? 'Saving...' : 'Reopen'}
                        </>
                      )}
                    </button>
                  </div>
                </div>

                <p className="rounded-xl border border-slate-100 bg-slate-50/80 p-3.5 text-sm leading-relaxed text-slate-700 whitespace-pre-line">
                  {inq.message}
                </p>

                {inq.reviewedBy && (
                  <p className="text-[11px] text-slate-400">
                    Reviewed by {inq.reviewedBy.name}
                    {inq.reviewedAt ? ` on ${formatDateTime(inq.reviewedAt)}` : ''}
                  </p>
                )}
              </div>
            );
          })}

          <div className="card overflow-hidden">
            <Pagination page={page} pages={pages} total={total} onPageChange={setPage} />
          </div>
        </div>
      )}
    </div>
  );
}
