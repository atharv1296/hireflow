import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Eye,
  Mail,
  RefreshCw,
  RotateCw,
  Search,
  Send,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  getEmailLogById,
  getEmailLogs,
  getEmailStats,
  retryEmail,
  retryFailedEmails,
} from '../api/emails';
import { getErrorMessage } from '../api/axios';
import { useToast } from '../context/ToastContext';
import { formatDateTime } from '../utils/formatters';
import EmptyState from '../components/ui/EmptyState';
import Modal from '../components/ui/Modal';
import Pagination from '../components/ui/Pagination';
import { CardSkeleton, TableSkeleton } from '../components/ui/Skeleton';

const STATUS_STYLE = {
  delivered: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  sent: 'border-blue-200 bg-blue-50 text-blue-700',
  pending: 'border-amber-200 bg-amber-50 text-amber-700',
  failed: 'border-rose-200 bg-rose-50 text-rose-700',
};

const EVENT_LABELS = {
  email_verification: 'Email Verification',
  application_received: 'Application Confirmation',
  application_status_changed: 'Stage Update',
  interview_scheduled: 'Interview Scheduled',
  interview_rescheduled: 'Interview Rescheduled',
  interview_cancelled: 'Interview Cancelled',
  offer_released: 'Offer Released',
  offer_accepted: 'Offer Accepted',
  application_rejected: 'Rejection Email',
  hr_application_received: 'HR: New Application',
  hr_candidate_verified: 'HR: Email Verified',
  hr_interview_updated: 'HR: Interview Alert',
  hr_feedback_submitted: 'HR: Feedback Alert',
  hr_offer_response: 'HR: Offer Response',
  employee_invitation: 'Employee Invitation',
  password_reset: 'Password Reset',
  account_status_changed: 'Account Status',
  security_password_changed: 'Security: Password Changed',
};

export default function EmailsPage() {
  const toast = useToast();

  const [stats, setStats] = useState(null);
  const [config, setConfig] = useState(null);
  const [logs, setLogs] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [eventFilter, setEventFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [retryingAll, setRetryingAll] = useState(false);
  const [retryingId, setRetryingId] = useState('');

  const [selectedLog, setSelectedLog] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const params = { page, limit: 20 };
      if (q.trim()) params.q = q.trim();
      if (statusFilter) params.status = statusFilter;
      if (eventFilter) params.eventType = eventFilter;

      const [statsRes, logsRes] = await Promise.all([getEmailStats(), getEmailLogs(params)]);
      setStats(statsRes.data.stats);
      setConfig(statsRes.data.config);
      setLogs(logsRes.data.logs || []);
      setTotal(logsRes.data.total || 0);
      setPages(logsRes.data.pages || 1);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to load email logs'));
    } finally {
      setLoading(false);
    }
  }, [page, q, statusFilter, eventFilter, toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleInspect = async (id) => {
    try {
      const { data } = await getEmailLogById(id);
      setSelectedLog(data.log);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to inspect email log'));
    }
  };

  const handleRetryOne = async (id) => {
    setRetryingId(id);
    try {
      const { data } = await retryEmail(id);
      toast.success(data.message || 'Email retried');
      await loadData();
      if (selectedLog?._id === id) setSelectedLog(data.log);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Retry attempt failed'));
      await loadData();
    } finally {
      setRetryingId('');
    }
  };

  const handleRetryAll = async () => {
    setRetryingAll(true);
    try {
      const { data } = await retryFailedEmails();
      toast.success(data.message || 'Batch retry completed');
      await loadData();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Bulk retry failed'));
    } finally {
      setRetryingAll(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Provider Config Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Email Delivery & Provider Status</h2>
          <p className="text-xs text-slate-500">
            Monitor verification, candidate notifications, HR alerts, and employee security emails
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button type="button" onClick={loadData} className="btn-secondary text-xs">
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
          <button
            type="button"
            disabled={retryingAll || !stats?.failed}
            onClick={handleRetryAll}
            className="btn-primary text-xs"
          >
            <RotateCw className={`h-3.5 w-3.5 ${retryingAll ? 'animate-spin' : ''}`} />
            {retryingAll ? 'Retrying...' : 'Retry Failed'}
          </button>
        </div>
      </div>

      {/* Safe Config Summary (no API keys / SMTP secrets exposed) */}
      {config && (
        <div className="card p-4 flex flex-wrap items-center justify-between gap-4 bg-slate-50/70">
          <div className="flex flex-wrap items-center gap-4 text-xs">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-indigo-600" />
              <span className="font-semibold text-slate-800">Provider:</span>
              <span className="uppercase font-bold text-slate-900">{config.provider}</span>
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                  config.configured
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : 'bg-amber-50 text-amber-700 border border-amber-200'
                }`}
              >
                {config.configured ? 'Configured' : 'Not Configured'}
              </span>
            </div>
            <span className="text-slate-500">
              From: <strong className="text-slate-700">{config.fromName} &lt;{config.fromEmail}&gt;</strong>
            </span>
            <span className="text-slate-500">
              Verify TTL: <strong className="text-slate-700">{config.verificationTtlMinutes} mins</strong>
            </span>
          </div>
          {!config.configured && (
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700">
              <AlertTriangle className="h-3.5 w-3.5" />
              Configure SMTP or Resend credentials in server/.env (never exposed to frontend)
            </span>
          )}
        </div>
      )}

      {/* KPI Cards */}
      {!stats && loading ? (
        <CardSkeleton count={4} />
      ) : (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
          <div className="card p-4">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Total Logged</span>
              <Mail className="h-4 w-4 text-slate-400" />
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">{stats?.total ?? 0}</p>
          </div>
          <div className="card p-4">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Sent / Accepted</span>
              <Send className="h-4 w-4 text-blue-500" />
            </div>
            <p className="mt-2 text-2xl font-bold text-blue-700 tabular-nums">{stats?.sent ?? 0}</p>
          </div>
          <div className="card p-4">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Delivered</span>
              <CheckCircle2 className="h-4 w-4 text-emerald-500" />
            </div>
            <p className="mt-2 text-2xl font-bold text-emerald-700 tabular-nums">{stats?.delivered ?? 0}</p>
          </div>
          <div className="card p-4">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Pending</span>
              <Clock className="h-4 w-4 text-amber-500" />
            </div>
            <p className="mt-2 text-2xl font-bold text-amber-700 tabular-nums">{stats?.pending ?? 0}</p>
          </div>
          <div className="card p-4">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Failed</span>
              <XCircle className="h-4 w-4 text-rose-500" />
            </div>
            <p className="mt-2 text-2xl font-bold text-rose-700 tabular-nums">{stats?.failed ?? 0}</p>
          </div>
        </div>
      )}

      {/* Search & Filter */}
      <div className="card p-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={q}
            onChange={(e) => {
              setPage(1);
              setQ(e.target.value);
            }}
            placeholder="Search recipient email, name, or subject..."
            className="input-field pl-9"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => {
            setPage(1);
            setStatusFilter(e.target.value);
          }}
          className="input-field"
        >
          <option value="">All Statuses</option>
          <option value="sent">Sent</option>
          <option value="delivered">Delivered</option>
          <option value="pending">Pending</option>
          <option value="failed">Failed</option>
        </select>
        <select
          value={eventFilter}
          onChange={(e) => {
            setPage(1);
            setEventFilter(e.target.value);
          }}
          className="input-field"
        >
          <option value="">All Event Types</option>
          {Object.entries(EVENT_LABELS).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>
      </div>

      {/* Email Logs Table */}
      {loading ? (
        <TableSkeleton rows={6} cols={6} />
      ) : logs.length === 0 ? (
        <EmptyState
          icon={Mail}
          title="No email logs found"
          description="System verification, candidate, interview, offer, and account emails will appear here."
        />
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <tr>
                  <th className="px-5 py-3">Recipient</th>
                  <th className="px-4 py-3">Event Type</th>
                  <th className="px-4 py-3">Subject</th>
                  <th className="px-4 py-3">Related</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.map((log) => (
                  <tr key={log._id} className="hover:bg-slate-50/60">
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-slate-900 text-xs">{log.recipientEmail}</p>
                      {log.recipientName && <p className="text-[11px] text-slate-500">{log.recipientName}</p>}
                    </td>
                    <td className="px-4 py-3.5 text-xs font-medium text-slate-700">
                      {EVENT_LABELS[log.eventType] || log.eventType}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600 max-w-xs truncate">{log.subject}</td>
                    <td className="px-4 py-3.5 text-xs">
                      {log.candidate?._id ? (
                        <Link
                          to={`/candidates/${log.candidate._id}`}
                          className="font-medium text-indigo-600 hover:underline"
                        >
                          {log.candidate.name}
                        </Link>
                      ) : log.user?.name ? (
                        <span className="text-slate-600">{log.user.name}</span>
                      ) : (
                        <span className="text-slate-400">{log.relatedEntity || '—'}</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold capitalize ${
                          STATUS_STYLE[log.status] || STATUS_STYLE.pending
                        }`}
                      >
                        {log.status}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-500 whitespace-nowrap">
                      {formatDateTime(log.sentAt || log.createdAt)}
                    </td>
                    <td className="px-4 py-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleInspect(log._id)}
                          className="btn-secondary px-2.5 py-1 text-xs"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Inspect
                        </button>
                        {log.status === 'failed' && log.canRetry && (
                          <button
                            type="button"
                            disabled={retryingId === log._id}
                            onClick={() => handleRetryOne(log._id)}
                            className="btn-primary px-2.5 py-1 text-xs"
                          >
                            <RotateCw className={`h-3.5 w-3.5 ${retryingId === log._id ? 'animate-spin' : ''}`} />
                            Retry
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={page} pages={pages} total={total} onPageChange={setPage} />
        </div>
      )}

      {/* Inspect Email Modal */}
      <Modal
        open={Boolean(selectedLog)}
        onClose={() => setSelectedLog(null)}
        title="Email Delivery Details"
        maxWidth="max-w-lg"
      >
        {selectedLog && (
          <div className="space-y-4 text-xs">
            <dl className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div>
                <dt className="text-slate-500">Recipient</dt>
                <dd className="font-semibold text-slate-900">{selectedLog.recipientEmail}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Status</dt>
                <dd className="font-semibold capitalize text-slate-900">{selectedLog.status}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Event</dt>
                <dd className="font-medium text-slate-900">
                  {EVENT_LABELS[selectedLog.eventType] || selectedLog.eventType}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Provider & Attempts</dt>
                <dd className="font-medium text-slate-900">
                  {selectedLog.provider} ({selectedLog.attempts}/{selectedLog.maxAttempts})
                </dd>
              </div>
              <div className="col-span-2">
                <dt className="text-slate-500">Subject</dt>
                <dd className="font-medium text-slate-900">{selectedLog.subject}</dd>
              </div>
              {selectedLog.providerMessageId && (
                <div className="col-span-2">
                  <dt className="text-slate-500">Provider Message ID</dt>
                  <dd className="font-mono text-[11px] text-slate-700 break-all">
                    {selectedLog.providerMessageId}
                  </dd>
                </div>
              )}
              {selectedLog.providerResponse && (
                <div className="col-span-2">
                  <dt className="text-slate-500">Provider Response</dt>
                  <dd className="text-slate-700">{selectedLog.providerResponse}</dd>
                </div>
              )}
            </dl>

            {selectedLog.errorMessage && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-rose-800">
                <p className="font-semibold mb-1">Failure Reason</p>
                <p>{selectedLog.errorMessage}</p>
              </div>
            )}

            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setSelectedLog(null)} className="btn-secondary">
                Close
              </button>
              {selectedLog.status === 'failed' && selectedLog.canRetry && (
                <button
                  type="button"
                  disabled={retryingId === selectedLog._id}
                  onClick={() => handleRetryOne(selectedLog._id)}
                  className="btn-primary"
                >
                  <RotateCw className={`h-3.5 w-3.5 ${retryingId === selectedLog._id ? 'animate-spin' : ''}`} />
                  Retry Delivery
                </button>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
