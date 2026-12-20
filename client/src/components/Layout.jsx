import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  Briefcase,
  Calendar,
  ChevronRight,
  ExternalLink,
  FileBadge2,
  GitBranch,
  GitCompare,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  MessageSquare,
  Search,
  Settings,
  ShieldCheck,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { ROLE_LABELS, formatDateTime } from '../utils/formatters';
import Badge from './ui/Badge';

const NAV_ITEMS = [
  { to: '/employee/dashboard', label: 'Dashboard', icon: LayoutDashboard, roles: ['admin', 'hr', 'manager', 'interviewer'] },
  { to: '/jobs', label: 'Jobs', icon: Briefcase, roles: ['admin', 'hr', 'manager', 'interviewer'] },
  { to: '/candidates', label: 'Candidates', icon: Users, roles: ['admin', 'hr', 'manager', 'interviewer'] },
  { to: '/candidates/compare', label: 'Compare', icon: GitCompare, roles: ['admin', 'hr', 'manager'] },
  { to: '/pipeline', label: 'Pipeline', icon: GitBranch, roles: ['admin', 'hr', 'manager'] },
  { to: '/interviews', label: 'Interviews', icon: Calendar, roles: ['admin', 'hr', 'manager', 'interviewer'] },
  { to: '/offers', label: 'Offers', icon: FileBadge2, roles: ['admin', 'hr'] },
  { to: '/analytics', label: 'Analytics', icon: BarChart3, roles: ['admin', 'hr', 'manager'] },
  { to: '/users', label: 'Users', icon: UserCog, roles: ['admin', 'hr'] },
  { to: '/inquiries', label: 'Enquiries', icon: MessageSquare, roles: ['admin', 'hr'] },
  { to: '/audit-logs', label: 'Audit Logs', icon: ShieldCheck, roles: ['admin'] },
  { to: '/emails', label: 'Email Logs', icon: Mail, roles: ['admin'] },
  { to: '/notifications', label: 'Notifications', icon: Bell, roles: ['admin', 'hr', 'manager', 'interviewer'] },
  { to: '/settings', label: 'Settings', icon: Settings, roles: ['admin', 'hr', 'manager', 'interviewer'] },
];

const ROUTE_TITLES = [
  { prefix: '/employee/dashboard', title: 'Employee Dashboard', crumbs: ['Workspace', 'Dashboard'] },
  { prefix: '/dashboard', title: 'Dashboard', crumbs: ['Home', 'Dashboard'] },
  { prefix: '/jobs/new', title: 'Create Job', crumbs: ['Jobs', 'New Job'] },
  { prefix: '/jobs/', title: 'Job Details', crumbs: ['Jobs', 'Details'] },
  { prefix: '/jobs', title: 'Job Openings', crumbs: ['Recruitment', 'Jobs'] },
  { prefix: '/candidates/compare', title: 'Compare Candidates', crumbs: ['Candidates', 'Compare'] },
  { prefix: '/candidates/', title: 'Candidate Profile', crumbs: ['Candidates', 'Profile'] },
  { prefix: '/candidates', title: 'Candidates', crumbs: ['Recruitment', 'Candidates'] },
  { prefix: '/pipeline', title: 'Recruitment Pipeline', crumbs: ['Recruitment', 'Pipeline'] },
  { prefix: '/interviews/schedule', title: 'Schedule Interview', crumbs: ['Interviews', 'Schedule'] },
  { prefix: '/interviews/', title: 'Interview Details', crumbs: ['Interviews', 'Details'] },
  { prefix: '/interviews', title: 'Interviews & Calendar', crumbs: ['Recruitment', 'Interviews'] },
  { prefix: '/offers/', title: 'Offer Details', crumbs: ['Offers', 'Details'] },
  { prefix: '/offers', title: 'Offer Management', crumbs: ['Recruitment', 'Offers'] },
  { prefix: '/analytics', title: 'Recruitment Analytics', crumbs: ['Insights', 'Analytics'] },
  { prefix: '/users', title: 'User Management', crumbs: ['Admin', 'Users'] },
  { prefix: '/inquiries', title: 'Contact Enquiries', crumbs: ['Admin', 'Enquiries'] },
  { prefix: '/audit-logs', title: 'Audit Logs', crumbs: ['Admin', 'Audit Logs'] },
  { prefix: '/emails', title: 'Email Logs & Delivery', crumbs: ['Admin', 'Email Logs'] },
  { prefix: '/notifications', title: 'Notifications', crumbs: ['Account', 'Notifications'] },
  { prefix: '/settings', title: 'Profile & Settings', crumbs: ['Account', 'Settings'] },
];

const ENTITY_ROUTES = {
  Candidate: (id) => `/candidates/${id}`,
  Interview: (id) => `/interviews/${id}`,
  Offer: (id) => `/offers/${id}`,
  Job: (id) => `/jobs/${id}`,
  ContactInquiry: () => '/inquiries',
  EmailLog: () => '/emails',
};

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [unreadCount, setUnreadCount] = useState(0);
  const [recentNotifs, setRecentNotifs] = useState([]);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const notifRef = useRef(null);
  const profileRef = useRef(null);

  const pageMeta =
    ROUTE_TITLES.find((item) => location.pathname.startsWith(item.prefix)) ||
    { title: 'HireFlow', crumbs: ['Home'] };

  const fetchNotifications = async () => {
    try {
      const { data } = await api.get('/notifications?limit=6');
      setUnreadCount(data.unreadCount || 0);
      setRecentNotifs(data.notifications || []);
    } catch {
      // Non-blocking polling fetch
    }
  };

  useEffect(() => {
    fetchNotifications();
    const timer = setInterval(fetchNotifications, 20000);
    window.addEventListener('focus', fetchNotifications);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', fetchNotifications);
    };
  }, [location.pathname]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (notifRef.current && !notifRef.current.contains(e.target)) setNotifOpen(false);
      if (profileRef.current && !profileRef.current.contains(e.target)) setProfileOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleGlobalSearch = (e) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;
    navigate(`/candidates?q=${encodeURIComponent(q)}`);
  };

  const handleNotificationClick = async (notif) => {
    try {
      if (!notif.isRead) {
        const { data } = await api.patch(`/notifications/${notif._id}/read`);
        setUnreadCount(data.unreadCount ?? 0);
        setRecentNotifs((prev) => prev.map((n) => (n._id === notif._id ? { ...n, isRead: true } : n)));
      }
    } catch {
      // ignore
    }
    setNotifOpen(false);
    const routeFn = ENTITY_ROUTES[notif.relatedEntity];
    if (routeFn && notif.relatedEntityId) {
      navigate(routeFn(notif.relatedEntityId));
    } else {
      navigate('/notifications');
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await api.patch('/notifications/read-all');
      setUnreadCount(0);
      setRecentNotifs((prev) => prev.map((n) => ({ ...n, isRead: true })));
    } catch {
      // ignore
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate('/employee/login');
  };

  const visibleNav = NAV_ITEMS.filter((item) => item.roles.includes(user?.role));

  const renderNavContent = () => (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center justify-between border-b border-slate-200/80 px-5">
        <Link to="/employee/dashboard" className="flex items-center gap-2.5" onClick={() => setSidebarOpen(false)}>
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-sm font-bold text-white shadow-xs">
            HF
          </div>
          <div>
            <span className="block text-sm font-semibold tracking-tight text-slate-900">HireFlow</span>
            <span className="block text-[10px] font-medium text-slate-400 uppercase tracking-wider">Internal ATS</span>
          </div>
        </Link>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {visibleNav.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition ${
                  isActive || (item.to === '/employee/dashboard' && location.pathname === '/dashboard')
                    ? 'bg-indigo-50 text-indigo-700'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`
              }
            >
              <span className="flex items-center gap-2.5">
                <Icon className="h-4 w-4 shrink-0" />
                {item.label}
              </span>
              {item.to === '/notifications' && unreadCount > 0 && (
                <span className="rounded-full bg-indigo-600 px-1.5 py-0.5 text-[10px] font-semibold text-white tabular-nums">
                  {unreadCount}
                </span>
              )}
            </NavLink>
          );
        })}
      </nav>

      <div className="border-t border-slate-200/80 p-3 space-y-2">
        <Link
          to="/"
          className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <span>Company Website</span>
          <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
        </Link>
        <Link
          to="/careers"
          className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
        >
          <span>Public Careers Portal</span>
          <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
        </Link>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:flex lg:w-64 lg:flex-col border-r border-slate-200/80 bg-white">
        {renderNavContent()}
      </aside>

      {/* Mobile Sidebar Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-900/40" onClick={() => setSidebarOpen(false)} />
          <aside className="relative z-10 w-64 bg-white h-full shadow-xl">{renderNavContent()}</aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-64">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-200/80 bg-white/95 backdrop-blur px-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <div className="hidden sm:flex items-center gap-1 text-[11px] font-medium text-slate-400">
                {pageMeta.crumbs.map((crumb, idx) => (
                  <span key={crumb} className="flex items-center gap-1">
                    {idx > 0 && <ChevronRight className="h-3 w-3" />}
                    <span>{crumb}</span>
                  </span>
                ))}
              </div>
              <h1 className="truncate text-base font-semibold text-slate-900">{pageMeta.title}</h1>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <form onSubmit={handleGlobalSearch} className="hidden md:flex relative w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search candidates, skills..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none"
              />
            </form>

            {/* Notifications Dropdown */}
            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={() => setNotifOpen((v) => !v)}
                className="relative rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                aria-label="Notifications"
              >
                <Bell className="h-4.5 w-4.5" />
                {unreadCount > 0 && (
                  <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-semibold text-white">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 rounded-xl border border-slate-200 bg-white shadow-xl z-40">
                  <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5">
                    <span className="text-xs font-semibold text-slate-900">Notifications</span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={handleMarkAllRead}
                        className="text-[11px] font-medium text-indigo-600 hover:text-indigo-700"
                      >
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                    {recentNotifs.length === 0 ? (
                      <p className="px-4 py-6 text-center text-xs text-slate-500">No notifications yet</p>
                    ) : (
                      recentNotifs.map((n) => (
                        <button
                          key={n._id}
                          type="button"
                          onClick={() => handleNotificationClick(n)}
                          className={`w-full text-left px-4 py-2.5 hover:bg-slate-50 transition ${
                            !n.isRead ? 'bg-indigo-50/40' : ''
                          }`}
                        >
                          <p className={`text-xs ${!n.isRead ? 'font-semibold text-slate-900' : 'text-slate-600'}`}>
                            {n.message}
                          </p>
                          <p className="mt-1 text-[10px] text-slate-400">{formatDateTime(n.createdAt)}</p>
                        </button>
                      ))
                    )}
                  </div>
                  <div className="border-t border-slate-100 px-4 py-2 text-center">
                    <Link
                      to="/notifications"
                      onClick={() => setNotifOpen(false)}
                      className="text-xs font-medium text-indigo-600 hover:text-indigo-700"
                    >
                      View all notifications
                    </Link>
                  </div>
                </div>
              )}
            </div>

            {/* Profile Dropdown */}
            <div className="relative" ref={profileRef}>
              <button
                type="button"
                onClick={() => setProfileOpen((v) => !v)}
                className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-left hover:bg-slate-50"
              >
                <div className="flex h-6 w-6 items-center justify-center rounded-full bg-indigo-100 text-xs font-semibold text-indigo-700">
                  {user?.name?.charAt(0)?.toUpperCase() || 'U'}
                </div>
                <div className="hidden sm:block leading-tight">
                  <p className="text-xs font-semibold text-slate-900 max-w-28 truncate">{user?.name}</p>
                  <p className="text-[10px] text-slate-500">{ROLE_LABELS[user?.role] || user?.role}</p>
                </div>
              </button>

              {profileOpen && (
                <div className="absolute right-0 mt-2 w-56 rounded-xl border border-slate-200 bg-white shadow-xl z-40 py-1.5">
                  <div className="border-b border-slate-100 px-3.5 py-2">
                    <p className="text-xs font-semibold text-slate-900 truncate">{user?.name}</p>
                    <p className="text-[11px] text-slate-500 truncate">{user?.email}</p>
                    <div className="mt-1.5">
                      <Badge value={user?.role} label={ROLE_LABELS[user?.role]} />
                    </div>
                  </div>
                  <Link
                    to="/settings"
                    onClick={() => setProfileOpen(false)}
                    className="flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Settings className="h-3.5 w-3.5" />
                    Profile & Settings
                  </Link>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="flex w-full items-center gap-2 px-3.5 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Log out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
