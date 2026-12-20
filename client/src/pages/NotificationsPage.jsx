import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, Check, CheckCheck } from 'lucide-react';
import api, { getErrorMessage } from '../api/axios';
import { useToast } from '../context/ToastContext';
import { formatDateTime } from '../utils/formatters';
import EmptyState from '../components/ui/EmptyState';
import Pagination from '../components/ui/Pagination';

const ENTITY_ROUTES = {
  Candidate: (id) => `/candidates/${id}`,
  Interview: (id) => `/interviews/${id}`,
  Offer: (id) => `/offers/${id}`,
  Job: (id) => `/jobs/${id}`,
};

export default function NotificationsPage() {
  const toast = useToast();
  const navigate = useNavigate();

  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  const fetchList = async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/notifications', {
        params: { page, limit: 15, ...(unreadOnly ? { unreadOnly: 'true' } : {}) },
      });
      setNotifications(data.notifications || []);
      setUnreadCount(data.unreadCount || 0);
      setPages(data.pages || 1);
      setTotal(data.total || 0);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to load notifications'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchList();
  }, [page, unreadOnly]);

  const markRead = async (id) => {
    try {
      const { data } = await api.patch(`/notifications/${id}/read`);
      setUnreadCount(data.unreadCount ?? 0);
      setNotifications((prev) => prev.map((n) => (n._id === id ? { ...n, isRead: true } : n)));
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to update notification'));
    }
  };

  const markAllRead = async () => {
    try {
      await api.patch('/notifications/read-all');
      setUnreadCount(0);
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      toast.success('All notifications marked as read');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to mark all as read'));
    }
  };

  const handleOpen = async (n) => {
    if (!n.isRead) await markRead(n._id);
    const fn = ENTITY_ROUTES[n.relatedEntity];
    if (fn && n.relatedEntityId) {
      navigate(fn(n.relatedEntityId));
    }
  };

  return (
    <div className="max-w-4xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setPage(1);
              setUnreadOnly(false);
            }}
            className={!unreadOnly ? 'btn-primary py-1.5 text-xs' : 'btn-secondary py-1.5 text-xs'}
          >
            All Notifications
          </button>
          <button
            type="button"
            onClick={() => {
              setPage(1);
              setUnreadOnly(true);
            }}
            className={unreadOnly ? 'btn-primary py-1.5 text-xs' : 'btn-secondary py-1.5 text-xs'}
          >
            Unread ({unreadCount})
          </button>
        </div>

        {unreadCount > 0 && (
          <button type="button" onClick={markAllRead} className="btn-secondary py-1.5 text-xs">
            <CheckCheck className="h-3.5 w-3.5" />
            Mark all as read
          </button>
        )}
      </div>

      {loading ? (
        <div className="card p-6 text-sm text-slate-500">Loading notifications...</div>
      ) : notifications.length === 0 ? (
        <EmptyState
          icon={Bell}
          title={unreadOnly ? 'All caught up!' : 'No notifications yet'}
          description="Updates on interviews, feedback, applications, and offers will appear here."
        />
      ) : (
        <div className="card overflow-hidden">
          <div className="divide-y divide-slate-100">
            {notifications.map((n) => (
              <div
                key={n._id}
                className={`flex items-start justify-between gap-4 px-5 py-4 transition ${
                  !n.isRead ? 'bg-indigo-50/40' : 'hover:bg-slate-50/60'
                }`}
              >
                <button type="button" onClick={() => handleOpen(n)} className="flex-1 text-left">
                  <div className="flex items-center gap-2">
                    {!n.isRead && <span className="h-2 w-2 rounded-full bg-indigo-600 shrink-0" />}
                    <p className={`text-sm ${!n.isRead ? 'font-semibold text-slate-900' : 'text-slate-700'}`}>
                      {n.message}
                    </p>
                  </div>
                  <p className="mt-1 text-xs text-slate-400">{formatDateTime(n.createdAt)}</p>
                </button>
                {!n.isRead && (
                  <button
                    type="button"
                    onClick={() => markRead(n._id)}
                    className="btn-secondary px-2.5 py-1 text-xs shrink-0"
                  >
                    <Check className="h-3.5 w-3.5" />
                    Read
                  </button>
                )}
              </div>
            ))}
          </div>
          <Pagination page={page} pages={pages} total={total} onPageChange={setPage} />
        </div>
      )}
    </div>
  );
}
