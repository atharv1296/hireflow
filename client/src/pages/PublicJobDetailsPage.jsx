import { useEffect, useState } from 'react';
import { ArrowLeft, Briefcase } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { getErrorMessage } from '../api/axios';
import { getPublicJobById } from '../api/jobs';
import PageMeta from '../components/common/PageMeta';
import LoadingSpinner from '../components/common/LoadingSpinner';
import Button from '../components/common/Button';
import EmptyState from '../components/ui/EmptyState';
import JobDetails from '../components/careers/JobDetails';

export default function PublicJobDetailsPage() {
  const { id } = useParams();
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

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <PageMeta
        title={job?.title || 'Role Details'}
        description={job ? `Apply for ${job.title} (${job.department}) at HireFlow.` : 'Open role details at HireFlow.'}
      />

      <div className="mb-6">
        <Link
          to="/careers"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#0A192F] transition"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to All Open Positions
        </Link>
      </div>

      {loading ? (
        <LoadingSpinner label="Loading position details..." />
      ) : error || !job ? (
        <EmptyState
          icon={Briefcase}
          title="Position not found or no longer accepting applications"
          description={error || 'This job opening may have been filled or closed.'}
          action={
            <Button to="/careers" variant="primary" size="sm">
              View Open Positions
            </Button>
          }
        />
      ) : (
        <JobDetails job={job} />
      )}
    </div>
  );
}
