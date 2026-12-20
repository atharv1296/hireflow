import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Briefcase, CheckCircle, Edit3, GitCompare, MapPin, PauseCircle, Star, Trash2, Users, XCircle } from 'lucide-react';
import api, { getErrorMessage } from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { JOB_STATUS_LABELS, JOB_TYPE_LABELS, formatDate, formatSalaryRange } from '../utils/formatters';
import Badge from '../components/ui/Badge';
import ConfirmDialog from '../components/ui/ConfirmDialog';

export default function JobDetailsPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [job, setJob] = useState(null);
  const [candidates, setCandidates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [acting, setActing] = useState(false);

  const isHrOrAdmin = ['admin', 'hr'].includes(user?.role);
  const canRank = ['admin', 'hr', 'manager'].includes(user?.role);
  const canEdit =
    isHrOrAdmin || (user?.role === 'manager' && String(job?.createdBy?._id || job?.createdBy) === String(user?._id));

  const fetchDetails = async () => {
    setLoading(true);
    setError('');
    try {
      const [jobRes, candRes] = await Promise.all([
        api.get(`/jobs/${id}`),
        canRank
          ? api.get(`/jobs/${id}/candidates/ranked`)
          : api.get('/candidates', { params: { job: id, limit: 25 } }),
      ]);
      setJob(jobRes.data.job);
      setCandidates(candRes.data.candidates || []);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load job details'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDetails();
  }, [id]);

  const handleStatusChange = async (status) => {
    setActing(true);
    try {
      const { data } = await api.patch(`/jobs/${id}/status`, { status });
      setJob((prev) => ({ ...prev, ...data.job }));
      toast.success(`Job status updated to ${JOB_STATUS_LABELS[status]}`);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to update job status'));
    } finally {
      setActing(false);
    }
  };

  const handleDelete = async () => {
    setActing(true);
    try {
      await api.delete(`/jobs/${id}`);
      toast.success('Job deleted');
      navigate('/jobs');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to delete job'));
      setDeleteOpen(false);
    } finally {
      setActing(false);
    }
  };

  if (loading) return <div className="card p-8 text-sm text-slate-500">Loading job...</div>;
  if (error) return <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{error}</div>;
  if (!job) return null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to="/jobs" className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900">
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Jobs
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          {isHrOrAdmin && job.status !== 'open' && (
            <button type="button" disabled={acting} onClick={() => handleStatusChange('open')} className="btn-primary">
              <CheckCircle className="h-4 w-4" />
              {job.status === 'draft' ? 'Approve & Open' : 'Reopen Job'}
            </button>
          )}
          {isHrOrAdmin && job.status === 'open' && (
            <button type="button" disabled={acting} onClick={() => handleStatusChange('hold')} className="btn-secondary">
              <PauseCircle className="h-4 w-4" />
              Put On Hold
            </button>
          )}
          {isHrOrAdmin && job.status !== 'closed' && (
            <button type="button" disabled={acting} onClick={() => handleStatusChange('closed')} className="btn-secondary">
              <XCircle className="h-4 w-4" />
              Close Job
            </button>
          )}
          {canEdit && (
            <Link to={`/jobs/${job._id}/edit`} className="btn-secondary">
              <Edit3 className="h-4 w-4" />
              Edit
            </Link>
          )}
          {isHrOrAdmin && (
            <button type="button" onClick={() => setDeleteOpen(true)} className="btn-danger">
              <Trash2 className="h-4 w-4" />
              Delete
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="card p-6 lg:col-span-2 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <div className="flex items-center gap-2.5">
                <h2 className="text-xl font-semibold text-slate-900">{job.title}</h2>
                <Badge value={job.status} label={JOB_STATUS_LABELS[job.status]} />
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-4 text-xs text-slate-500">
                <span className="flex items-center gap-1">
                  <Briefcase className="h-3.5 w-3.5" />
                  {job.department}
                </span>
                <span className="flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5" />
                  {job.location}
                </span>
                <span>{JOB_TYPE_LABELS[job.type] || job.type}</span>
              </div>
            </div>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">Description</h3>
            <p className="whitespace-pre-line text-sm leading-relaxed text-slate-700">
              {job.description || 'No description provided.'}
            </p>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">Required Skills</h3>
            {job.skills?.length ? (
              <div className="flex flex-wrap gap-1.5">
                {job.skills.map((skill) => (
                  <span key={skill} className="rounded-md bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
                    {skill}
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-500">No specific skills listed.</p>
            )}
          </div>
        </div>

        <div className="card p-6 space-y-4">
          <h3 className="text-sm font-semibold text-slate-900 border-b border-slate-100 pb-3">Requisition Info</h3>
          <dl className="space-y-3 text-xs">
            <div className="flex justify-between">
              <dt className="text-slate-500">Experience</dt>
              <dd className="font-medium text-slate-900">
                {job.experienceMin ?? 0}
                {job.experienceMax != null ? ` – ${job.experienceMax}` : '+'} yrs
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Compensation</dt>
              <dd className="font-medium text-slate-900">{formatSalaryRange(job.salaryMin, job.salaryMax)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Positions Filled</dt>
              <dd className="font-medium text-slate-900 tabular-nums">
                {job.filled} / {job.openings}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Created By</dt>
              <dd className="font-medium text-slate-900">{job.createdBy?.name || '—'}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Approved By</dt>
              <dd className="font-medium text-slate-900">{job.approvedBy?.name || 'Pending approval'}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Created On</dt>
              <dd className="font-medium text-slate-900">{formatDate(job.createdAt)}</dd>
            </div>
          </dl>
        </div>
      </div>

      <div className="card p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Users className="h-4 w-4 text-slate-400" />
            {canRank ? `Ranked Candidates (${candidates.length})` : `Applicants (${candidates.length})`}
          </h3>
          <div className="flex items-center gap-3">
            {canRank && candidates.length >= 2 && (
              <Link
                to={`/candidates/compare?ids=${candidates
                  .slice(0, 4)
                  .map((c) => c._id)
                  .join(',')}`}
                className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:underline"
              >
                <GitCompare className="h-3.5 w-3.5" />
                Compare Top {Math.min(candidates.length, 4)}
              </Link>
            )}
            <Link to={`/candidates?job=${job._id}`} className="text-xs font-medium text-indigo-600 hover:underline">
              View in Candidates
            </Link>
          </div>
        </div>
        {candidates.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-500">No applicants for this job yet.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {candidates.map((c, idx) => (
              <div key={c._id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                <div>
                  <div className="flex items-center gap-2">
                    {canRank && (
                      <span className="text-xs font-semibold text-slate-400 tabular-nums">#{idx + 1}</span>
                    )}
                    <Link to={`/candidates/${c._id}`} className="font-medium text-slate-900 hover:text-indigo-600">
                      {c.name}
                    </Link>
                  </div>
                  <p className="text-xs text-slate-500">
                    {c.email} · {c.experience ?? 0} yrs exp
                  </p>
                  {c.match && (
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      {c.match.matchedSkills.map((s) => (
                        <span key={`m-${s}`} className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700">
                          ✓ {s}
                        </span>
                      ))}
                      {c.match.missingSkills.map((s) => (
                        <span key={`x-${s}`} className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-700">
                          Missing: {s}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-2.5">
                  {c.match && (
                    <span
                      title={c.match.explanation}
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums ${
                        c.match.matchScore >= 75
                          ? 'bg-emerald-50 text-emerald-700'
                          : c.match.matchScore >= 45
                            ? 'bg-amber-50 text-amber-700'
                            : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {c.match.matchScore}% Match
                    </span>
                  )}
                  {c.avgScore != null && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 tabular-nums">
                      <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                      {c.avgScore}
                    </span>
                  )}
                  <Badge value={c.stage} />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={handleDelete}
        title="Delete Job Opening"
        message={`Are you sure you want to delete "${job.title}"? Jobs with existing candidates cannot be deleted.`}
        confirmLabel="Delete Job"
        danger
        loading={acting}
      />
    </div>
  );
}
