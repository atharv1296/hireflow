import { ArrowRight, Briefcase, Clock, IndianRupee, MapPin } from 'lucide-react';
import { Link } from 'react-router-dom';
import { JOB_TYPE_LABELS, formatSalaryRange } from '../../utils/formatters';
import Button from '../common/Button';

export default function JobCard({ job }) {
  const experienceText =
    job.experienceMax != null
      ? `${job.experienceMin ?? 0}–${job.experienceMax} yrs`
      : `${job.experienceMin ?? 0}+ yrs`;
  const hasPublicSalary = job.salaryMin != null || job.salaryMax != null;
  const remainingOpenings = Math.max((job.openings || 1) - (job.filled || 0), 1);

  return (
    <article className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-xs transition hover:border-blue-200 hover:shadow-md">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700">
            {job.department}
          </span>
          <span className="text-xs font-medium text-slate-500">
            {remainingOpenings} {remainingOpenings === 1 ? 'opening' : 'openings'}
          </span>
        </div>

        <Link to={`/careers/jobs/${job._id}`} className="mt-3 block focus:outline-none">
          <h3 className="text-lg font-bold text-[#0A192F] group-hover:text-blue-600 transition">
            {job.title}
          </h3>
        </Link>

        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5 text-slate-400" />
            {job.location}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Briefcase className="h-3.5 w-3.5 text-slate-400" />
            {JOB_TYPE_LABELS[job.type] || job.type}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Clock className="h-3.5 w-3.5 text-slate-400" />
            {experienceText} exp
          </span>
          {hasPublicSalary && (
            <span className="inline-flex items-center gap-1 font-medium text-slate-700">
              <IndianRupee className="h-3.5 w-3.5 text-slate-400" />
              {formatSalaryRange(job.salaryMin, job.salaryMax)}
            </span>
          )}
        </div>

        {job.description && (
          <p className="mt-3 line-clamp-2 text-sm text-slate-600 leading-relaxed">{job.description}</p>
        )}

        {job.skills?.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-1.5">
            {job.skills.slice(0, 4).map((skill) => (
              <span
                key={skill}
                className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700"
              >
                {skill}
              </span>
            ))}
            {job.skills.length > 4 && (
              <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-500">
                +{job.skills.length - 4} more
              </span>
            )}
          </div>
        )}
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-2.5 border-t border-slate-100 pt-4">
        <Button to={`/careers/jobs/${job._id}`} variant="secondary" size="sm" className="flex-1">
          View Details
        </Button>
        <Button to={`/careers/apply/${job._id}`} variant="primary" size="sm" className="flex-1">
          Apply Now
          <ArrowRight className="h-3.5 w-3.5" />
        </Button>
      </div>
    </article>
  );
}
