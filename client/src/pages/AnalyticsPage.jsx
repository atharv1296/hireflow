import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import api, { getErrorMessage } from '../api/axios';
import Badge from '../components/ui/Badge';
import { CardSkeleton } from '../components/ui/Skeleton';

const PIE_COLORS = ['#4f46e5', '#0ea5e9', '#10b981', '#f59e0b', '#ec4899', '#64748b'];

export default function AnalyticsPage() {
  const [stats, setStats] = useState(null);
  const [funnelData, setFunnelData] = useState({ funnel: [], applicantsPerJob: [] });
  const [sources, setSources] = useState([]);
  const [interviewStats, setInterviewStats] = useState({ byStatus: [], byRound: [], interviewerWorkload: [] });
  const [bottlenecks, setBottlenecks] = useState(null);
  const [comparisons, setComparisons] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [selectedJob, setSelectedJob] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const loadAll = async () => {
      setLoading(true);
      setError('');
      try {
        const [statsRes, funnelRes, sourcesRes, ivRes, bnRes, compRes, jobsRes] = await Promise.all([
          api.get('/dashboard/stats'),
          api.get('/dashboard/funnel'),
          api.get('/dashboard/sources'),
          api.get('/dashboard/interviews'),
          api.get('/dashboard/bottlenecks'),
          api.get('/feedback/compare'),
          api.get('/jobs', { params: { limit: 100 } }),
        ]);
        if (!active) return;
        setStats(statsRes.data.stats || {});
        setFunnelData(funnelRes.data);
        setSources((sourcesRes.data.sources || []).filter((s) => s.count > 0));
        setInterviewStats(ivRes.data);
        setBottlenecks(bnRes.data);
        setComparisons(compRes.data.comparisons || []);
        setJobs(jobsRes.data.jobs || []);
      } catch (err) {
        if (active) setError(getErrorMessage(err, 'Failed to load analytics'));
      } finally {
        if (active) setLoading(false);
      }
    };
    loadAll();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    api
      .get('/feedback/compare', { params: selectedJob ? { job: selectedJob } : {} })
      .then((res) => setComparisons(res.data.comparisons || []))
      .catch(() => {});
  }, [selectedJob]);

  if (loading) return <CardSkeleton count={4} />;
  if (error) return <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{error}</div>;

  return (
    <div className="space-y-6">
      {/* KPI summary */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="card p-5">
          <p className="text-xs font-medium text-slate-500">Total Applicants</p>
          <p className="mt-2 text-2xl font-semibold text-slate-900 tabular-nums">{stats?.totalCandidates ?? 0}</p>
        </div>
        <div className="card p-5">
          <p className="text-xs font-medium text-slate-500">Hired Candidates</p>
          <p className="mt-2 text-2xl font-semibold text-emerald-700 tabular-nums">{stats?.hiredCandidates ?? 0}</p>
        </div>
        <div className="card p-5">
          <p className="text-xs font-medium text-slate-500">Conversion Rate</p>
          <p className="mt-2 text-2xl font-semibold text-indigo-700 tabular-nums">{stats?.conversionRate ?? 0}%</p>
        </div>
        <div className="card p-5">
          <p className="text-xs font-medium text-slate-500">Average Time to Hire</p>
          <p className="mt-2 text-2xl font-semibold text-slate-900 tabular-nums">{stats?.averageTimeToHireDays ?? 0} days</p>
        </div>
      </div>

      {/* Funnel & Sources */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="card p-5">
          <h2 className="text-sm font-semibold text-slate-900 mb-4">Recruitment Funnel</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={funnelData.funnel || []} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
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
          <h2 className="text-sm font-semibold text-slate-900 mb-4">Application Source Breakdown</h2>
          {sources.length === 0 ? (
            <p className="py-20 text-center text-xs text-slate-500">No application source data yet.</p>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={sources} dataKey="count" nameKey="source" cx="50%" cy="50%" innerRadius={55} outerRadius={85} paddingAngle={3}>
                    {sources.map((entry, idx) => (
                      <Cell key={entry.source} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ borderRadius: 10, borderColor: '#e2e8f0', fontSize: 12 }} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Applicants per Job & Interviewer Workload */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="card p-5">
          <h2 className="text-sm font-semibold text-slate-900 mb-4">Applicants per Job</h2>
          {(funnelData.applicantsPerJob || []).length === 0 ? (
            <p className="py-20 text-center text-xs text-slate-500">No applicants per job yet.</p>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={funnelData.applicantsPerJob.slice(0, 8)} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="title" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={{ borderRadius: 10, borderColor: '#e2e8f0', fontSize: 12 }} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="applicants" name="Applicants" fill="#0ea5e9" radius={[5, 5, 0, 0]} />
                  <Bar dataKey="hired" name="Hired" fill="#10b981" radius={[5, 5, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="card p-5">
          <h2 className="text-sm font-semibold text-slate-900 mb-4">Interviewer Workload</h2>
          {(interviewStats.interviewerWorkload || []).length === 0 ? (
            <p className="py-20 text-center text-xs text-slate-500">No interviews assigned yet.</p>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={interviewStats.interviewerWorkload} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={{ borderRadius: 10, borderColor: '#e2e8f0', fontSize: 12 }} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="scheduled" name="Scheduled" stackId="a" fill="#6366f1" />
                  <Bar dataKey="completed" name="Completed" stackId="a" fill="#10b981" radius={[5, 5, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Recruitment Bottlenecks */}
      {bottlenecks && (
        <div className="card p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Recruitment Bottlenecks & Stage Velocity</h2>
              <p className="text-xs text-slate-500">
                Real-time pipeline aging (stalled threshold: {bottlenecks.stalledThresholdDays} days) and pending operational queues
              </p>
            </div>
            <div className="flex gap-3 text-xs">
              <span className="rounded-lg bg-amber-50 border border-amber-200 px-2.5 py-1 font-medium text-amber-800">
                Awaiting Feedback: {bottlenecks.operationalBottlenecks?.awaitingFeedbackCount ?? 0}
              </span>
              <span className="rounded-lg bg-slate-100 border border-slate-200 px-2.5 py-1 font-medium text-slate-700">
                Expiring Offers: {bottlenecks.operationalBottlenecks?.expiringOffersCount ?? 0}
              </span>
            </div>
          </div>

          {bottlenecks.alerts?.length > 0 ? (
            <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
              {bottlenecks.alerts.map((alert, idx) => (
                <div
                  key={`${alert.area}-${idx}`}
                  className={`rounded-lg border px-3.5 py-2.5 text-xs ${
                    alert.severity === 'high'
                      ? 'border-rose-200 bg-rose-50 text-rose-900'
                      : alert.severity === 'medium'
                        ? 'border-amber-200 bg-amber-50 text-amber-900'
                        : 'border-sky-200 bg-sky-50 text-sky-900'
                  }`}
                >
                  <strong className="font-semibold">{alert.area}:</strong> {alert.message}
                </div>
              ))}
            </div>
          ) : (
            <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800">
              No critical recruitment bottlenecks detected across active stages or interview scorecards.
            </p>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Active Stage</th>
                  <th className="px-4 py-2.5">Candidates in Stage</th>
                  <th className="px-4 py-2.5">Average Dwell Time</th>
                  <th className="px-4 py-2.5">Stalled ({bottlenecks.stalledThresholdDays}+ days)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(bottlenecks.stageBottlenecks || []).map((sb) => (
                  <tr key={sb.stage}>
                    <td className="px-4 py-2.5 font-semibold text-slate-800">
                      <Badge value={sb.stage} />
                    </td>
                    <td className="px-4 py-2.5 tabular-nums">{sb.activeCount}</td>
                    <td className="px-4 py-2.5 tabular-nums">{sb.avgDaysInStage} days</td>
                    <td className="px-4 py-2.5 tabular-nums">
                      <span className={sb.stalledCount > 0 ? 'font-semibold text-rose-700' : 'text-slate-500'}>
                        {sb.stalledCount}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Candidate Evaluation Comparison */}
      <div className="card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Candidate Evaluation Comparison</h2>
            <p className="text-xs text-slate-500">Side-by-side average ratings from submitted interview scorecards</p>
          </div>
          <select
            value={selectedJob}
            onChange={(e) => setSelectedJob(e.target.value)}
            className="input-field w-full sm:w-64"
          >
            <option value="">All Jobs</option>
            {jobs.map((j) => (
              <option key={j._id} value={j._id}>
                {j.title}
              </option>
            ))}
          </select>
        </div>

        {comparisons.length === 0 ? (
          <p className="py-8 text-center text-xs text-slate-500">No evaluated candidates available for comparison.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Candidate</th>
                  <th className="px-4 py-2.5">Job</th>
                  <th className="px-4 py-2.5">Stage</th>
                  <th className="px-4 py-2.5">Tech</th>
                  <th className="px-4 py-2.5">Comm</th>
                  <th className="px-4 py-2.5">Problem</th>
                  <th className="px-4 py-2.5">Culture</th>
                  <th className="px-4 py-2.5">Overall</th>
                  <th className="px-4 py-2.5">Recommendations</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {comparisons.map((row) => (
                  <tr key={row.candidate._id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-semibold text-slate-900">
                      <Link to={`/candidates/${row.candidate._id}`} className="hover:text-indigo-600">
                        {row.candidate.name}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{row.candidate.job?.title}</td>
                    <td className="px-4 py-3">
                      <Badge value={row.candidate.stage} />
                    </td>
                    <td className="px-4 py-3 tabular-nums">{row.averages?.technical ?? '—'}</td>
                    <td className="px-4 py-3 tabular-nums">{row.averages?.communication ?? '—'}</td>
                    <td className="px-4 py-3 tabular-nums">{row.averages?.problemSolving ?? '—'}</td>
                    <td className="px-4 py-3 tabular-nums">{row.averages?.cultureFit ?? '—'}</td>
                    <td className="px-4 py-3 font-semibold text-indigo-700 tabular-nums">{row.averages?.overall ?? '—'}</td>
                    <td className="px-4 py-3 text-slate-600">
                      Hire: {row.recommendations.Hire} · Hold: {row.recommendations.Hold} · No: {row.recommendations['No Hire']}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
