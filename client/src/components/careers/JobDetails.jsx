import { ArrowRight, Briefcase, Building2, Calendar, CheckCircle2, Clock, IndianRupee, MapPin, Users } from 'lucide-react';
import { JOB_TYPE_LABELS, formatDate, formatSalaryRange } from '../../utils/formatters';
import Button from '../common/Button';

export default function JobDetails({ job }) {
  const experienceText =
    job.experienceMax != null
      ? `${job.experienceMin ?? 0}–${job.experienceMax} years`
      : `${job.experienceMin ?? 0}+ years`;
  const hasPublicSalary = job.salaryMin != null || job.salaryMax != null;
  const remainingOpenings = Math.max((job.openings || 1) - (job.filled || 0), 1);

  return (
    <div className="space-y-6">
      {/* Summary Header Card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <span className="inline-flex items-center rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
              {job.department}
            </span>
            <h1 className="mt-3 text-2xl font-bold tracking-tight text-[#0A192F] sm:text-3xl">
              {job.title}
            </h1>

            <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-4 w-4 text-slate-400" />
                {job.location}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Briefcase className="h-4 w-4 text-slate-400" />
                {JOB_TYPE_LABELS[job.type] || job.type}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Clock className="h-4 w-4 text-slate-400" />
                {experienceText} experience
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Users className="h-4 w-4 text-slate-400" />
                {remainingOpenings} {remainingOpenings === 1 ? 'open position' : 'open positions'}
              </span>
              {hasPublicSalary && (
                <span className="inline-flex items-center gap-1 font-semibold text-slate-800">
                  <IndianRupee className="h-4 w-4 text-slate-400" />
                  {formatSalaryRange(job.salaryMin, job.salaryMax)}
                </span>
              )}
              {job.createdAt && (
                <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                  <Calendar className="h-3.5 w-3.5 text-slate-400" />
                  Posted {formatDate(job.createdAt)}
                </span>
              )}
            </div>
          </div>

          <div className="shrink-0">
            <Button to={`/careers/apply/${job._id}`} variant="primary" size="lg">
              Apply Now
              <ArrowRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>

      {/* Main Details Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-8 space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8 space-y-4">
            <h2 className="text-lg font-bold text-[#0A192F]">Role Overview & Responsibilities</h2>
            <p className="whitespace-pre-line text-sm leading-relaxed text-slate-700">
              {job.description ||
                'Detailed responsibilities for this opening will be shared with shortlisted candidates during screening.'}
            </p>
          </div>

          {job.skills?.length > 0 && (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8 space-y-4">
              <h2 className="text-lg font-bold text-[#0A192F]">Required Skills</h2>
              <div className="flex flex-wrap gap-2">
                {job.skills.map((skill) => (
                  <span
                    key={skill}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-blue-100 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-800"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 text-blue-600" />
                    {skill}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        <aside className="lg:col-span-4 space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
            <h2 className="text-base font-bold text-[#0A192F]">Qualifications & Summary</h2>
            <dl className="divide-y divide-slate-100 text-sm">
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-slate-500">Department</dt>
                <dd className="font-semibold text-slate-900">{job.department}</dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-slate-500">Work Location</dt>
                <dd className="font-semibold text-slate-900">{job.location}</dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-slate-500">Employment Type</dt>
                <dd className="font-semibold text-slate-900">{JOB_TYPE_LABELS[job.type] || job.type}</dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-slate-500">Experience</dt>
                <dd className="font-semibold text-slate-900">{experienceText}</dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-slate-500">Openings</dt>
                <dd className="font-semibold text-slate-900">{remainingOpenings}</dd>
              </div>
              {hasPublicSalary && (
                <div className="flex items-center justify-between py-2.5">
                  <dt className="text-slate-500">Compensation</dt>
                  <dd className="font-semibold text-slate-900">
                    {formatSalaryRange(job.salaryMin, job.salaryMax)}
                  </dd>
                </div>
              )}
            </dl>

            <div className="pt-2">
              <Button to={`/careers/apply/${job._id}`} variant="navy" className="w-full">
                Submit Application
                <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </div>

          <div className="rounded-2xl border border-blue-100 bg-blue-50/70 p-5 text-xs text-slate-700 leading-relaxed space-y-2">
            <div className="flex items-center gap-2 font-semibold text-[#0A192F]">
              <Building2 className="h-4 w-4 text-blue-600" />
              Quick Resume Autofill
            </div>
            <p>
              Upload a PDF resume on the next step to automatically pre-fill your name, contact details,
              education, and skills for faster review.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
