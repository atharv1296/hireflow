import { useEffect, useState } from 'react';
import { ArrowLeft, Briefcase, MapPin } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { getErrorMessage } from '../api/axios';
import { getPublicJobById } from '../api/jobs';
import { JOB_TYPE_LABELS } from '../utils/formatters';
import PageMeta from '../components/common/PageMeta';
import LoadingSpinner from '../components/common/LoadingSpinner';
import Button from '../components/common/Button';
import EmptyState from '../components/ui/EmptyState';
import ApplicationForm from '../components/careers/ApplicationForm';

export default function ApplyJobPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [job, setJob] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const loadJob = async () => {
      try {
        setLoading(true);
        setError('');
        const { data } = await getPublicJobById(id);
        const resolved = data?.job || (data?._id ? data : null);
        if (active) setJob(resolved);
      } catch (err) {
        if (active) setError(getErrorMessage(err));
      } finally {
        if (active) setLoading(false);
      }
    };
    loadJob();
    return () => {
      active = false;
    };
  }, [id]);

  const handleSuccess = (application, appliedJob) => {
    navigate('/careers/success', {
      state: {
        application,
        job: {
          _id: appliedJob._id,
          title: appliedJob.title,
          department: appliedJob.department,
          location: appliedJob.location,
        },
      },
    });
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
      <PageMeta
        title={job ? `Apply · ${job.title}` : 'Apply for Position'}
        description="Submit your job application and PDF resume through HireFlow Careers."
      />

      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <Link
          to={job ? `/careers/jobs/${job._id}` : '/careers'}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#0A192F] transition"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          {job ? 'Back to Role Description' : 'Back to Careers'}
        </Link>
      </div>

      {loading ? (
        <LoadingSpinner label="Preparing application form..." />
      ) : error || !job ? (
        <EmptyState
          icon={Briefcase}
          title="Cannot apply to this position"
          description={error || 'This job opening is closed or no longer exists.'}
          action={
            <Button to="/careers" variant="primary" size="sm">
              Browse Open Positions
            </Button>
          }
        />
      ) : (
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <span className="inline-flex items-center rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700">
              {job.department}
            </span>
            <h1 className="mt-2 text-2xl font-bold text-[#0A192F]">Apply for {job.title}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5 text-slate-400" />
                {job.location}
              </span>
              <span>{JOB_TYPE_LABELS[job.type] || job.type}</span>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
            <ApplicationForm job={job} onSuccess={handleSuccess} />
          </div>
        </div>
      )}
    </div>
  );
}
