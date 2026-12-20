import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Briefcase,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileBadge2,
  TrendingUp,
  UserCheck,
  UserX,
  Users,
} from 'lucide-react';
import api, { getErrorMessage } from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { formatDateTime } from '../utils/formatters';
import Badge from '../components/ui/Badge';
import { CardSkeleton } from '../components/ui/Skeleton';

function StatCard({ label, value, icon: Icon, tone = 'indigo', hint }) {
  const colors = {
    indigo: 'bg-indigo-50 text-indigo-600',
    emerald: 'bg-emerald-50 text-emerald-600',
    amber: 'bg-amber-50 text-amber-600',
    rose: 'bg-rose-50 text-rose-600',
    sky: 'bg-sky-50 text-sky-600',
    slate: 'bg-slate-100 text-slate-600',
  };
  return (
    <div className="card p-5">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs font-medium text-slate-500">{label}</p>
          <p className="mt-2 text-2xl font-semibold text-slate-900 tabular-nums">{value}</p>
          {hint && <p className="mt-1 text-[11px] text-slate-400">{hint}</p>}
        </div>
        <div className={`flex h-9 w-9 items-center justify-center rounded-lg ${colors[tone] || colors.indigo}`}>
          <Icon className="h-4.5 w-4.5" />
        </div>
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [funnel, setFunnel] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const requests = [api.get('/dashboard/stats')];
        if (user?.role !== 'interviewer') {
          requests.push(api.get('/dashboard/funnel'));
        }
        const [statsRes, funnelRes] = await Promise.all(requests);
        if (!active) return;
        setData(statsRes.data);
        if (funnelRes) setFunnel(funnelRes.data.funnel || []);
      } catch (err) {
        if (active) setError(getErrorMessage(err, 'Failed to load dashboard metrics'));
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [user?.role]);

  if (loading) return <CardSkeleton count={6} />;

  if (error) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{error}</div>
    );
  }

  const stats = data?.stats || {};
  const upcomingInterviews = data?.upcomingInterviews || [];
  const recentActivities = data?.recentActivities || [];

  if (user?.role === 'interviewer') {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard label="Assigned Interviews" value={stats.assignedInterviews ?? 0} icon={Calendar} tone="indigo" />
          <StatCard label="Upcoming Interviews" value={stats.upcomingInterviewsCount ?? 0} icon={Clock} tone="sky" />
          <StatCard label="Completed Interviews" value={stats.completedInterviews ?? 0} icon={CheckCircle2} tone="emerald" />
          <StatCard label="Pending Feedback" value={stats.pendingFeedbackCount ?? 0} icon={ClipboardCheck} tone="amber" />
        </div>

        <div className="card p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-slate-900">Your Upcoming Interviews</h2>
            <Link to="/interviews" className="text-xs font-medium text-indigo-600 hover:text-indigo-700">
              View all interviews
            </Link>
          </div>
          {upcomingInterviews.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500">No upcoming interviews scheduled for you.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {upcomingInterviews.map((iv) => (
                <div key={iv._id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div>
                    <Link to={`/interviews/${iv._id}`} className="text-sm font-medium text-slate-900 hover:text-indigo-600">
                      {iv.candidate?.name} — {iv.round}
                    </Link>
                    <p className="text-xs text-slate-500">
                      {iv.job?.title} · {formatDateTime(iv.startTime)} ({iv.mode})
                    </p>
                  </div>
                  <Link to={`/interviews/${iv._id}`} className="btn-secondary px-3 py-1.5 text-xs">
                    View Details
                  </Link>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <StatCard label="Total Candidates" value={stats.totalCandidates ?? 0} icon={Users} tone="indigo" />
        <StatCard label="Open Jobs" value={stats.openJobs ?? 0} icon={Briefcase} tone="emerald" />
        <StatCard label="Interviews This Week" value={stats.interviewsThisWeek ?? 0} icon={Calendar} tone="sky" />
        <StatCard
          label={user?.role === 'manager' ? 'In Offer Stage' : 'Pending Offers'}
          value={stats.pendingOffers ?? 0}
          icon={FileBadge2}
          tone="amber"
        />
        <StatCard label="Hired Candidates" value={stats.hiredCandidates ?? 0} icon={UserCheck} tone="emerald" />
        <StatCard label="Rejected Candidates" value={stats.rejectedCandidates ?? 0} icon={UserX} tone="rose" />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <StatCard
          label="Average Time to Hire"
          value={`${stats.averageTimeToHireDays ?? 0} days`}
          icon={Clock}
          tone="slate"
          hint="Calculated from candidate application to hire date"
        />
        <StatCard
          label="Hiring Conversion Rate"
          value={`${stats.conversionRate ?? 0}%`}
          icon={TrendingUp}
          tone="indigo"
          hint="Hired candidates divided by total applicants"
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="card p-5 lg:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-slate-900">Recruitment Funnel</h2>
            <Link to="/analytics" className="text-xs font-medium text-indigo-600 hover:text-indigo-700">
              Detailed analytics
            </Link>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={funnel} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="stage" tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ borderRadius: 10, borderColor: '#e2e8f0', fontSize: 12 }} />
                <Bar dataKey="count" fill="#4f46e5" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-slate-900">Upcoming Interviews</h2>
            <Link to="/interviews" className="text-xs font-medium text-indigo-600 hover:text-indigo-700">
              Calendar
            </Link>
          </div>
          {upcomingInterviews.length === 0 ? (
            <p className="py-10 text-center text-xs text-slate-500">No upcoming interviews scheduled</p>
          ) : (
            <div className="space-y-3">
              {upcomingInterviews.map((iv) => (
                <Link
                  key={iv._id}
                  to={`/interviews/${iv._id}`}
                  className="block rounded-lg border border-slate-100 p-3 hover:bg-slate-50 transition"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900 truncate">{iv.candidate?.name}</span>
                    <Badge value={iv.status} />
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-500 truncate">
                    {iv.round} · {iv.interviewer?.name}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-400">{formatDateTime(iv.startTime)}</p>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="card p-5">
        <h2 className="text-sm font-semibold text-slate-900 mb-4">Recent Recruitment Activity</h2>
        {recentActivities.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-500">No activity recorded yet.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {recentActivities.map((act) => (
              <div key={act._id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="h-2 w-2 rounded-full bg-indigo-500 shrink-0" />
                  <span className="text-slate-700 truncate">{act.description}</span>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  {act.candidate?._id && (
                    <Link to={`/candidates/${act.candidate._id}`} className="font-medium text-indigo-600 hover:underline">
                      {act.candidate.name}
                    </Link>
                  )}
                  <span className="text-slate-400">{formatDateTime(act.createdAt)}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
