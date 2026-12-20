import { useCallback, useEffect, useState } from 'react';
import { Briefcase, RefreshCw } from 'lucide-react';
import { getErrorMessage } from '../api/axios';
import { getPublicJobs } from '../api/jobs';
import PageMeta from '../components/common/PageMeta';
import SectionHeading from '../components/common/SectionHeading';
import Button from '../components/common/Button';
import EmptyState from '../components/ui/EmptyState';
import Pagination from '../components/ui/Pagination';
import { CardSkeleton } from '../components/ui/Skeleton';
import CareersHero from '../components/careers/CareersHero';
import JobSearch from '../components/careers/JobSearch';
import JobFilters from '../components/careers/JobFilters';
import JobCard from '../components/careers/JobCard';
import BenefitsSection from '../components/careers/BenefitsSection';
import RecruitmentProcess from '../components/careers/RecruitmentProcess';

const PAGE_LIMIT = 8;

export default function CareersPage() {
  const [jobs, setJobs] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [knownLocations, setKnownLocations] = useState([]);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [page, setPage] = useState(1);

  const [q, setQ] = useState('');
  const [department, setDepartment] = useState('');
  const [location, setLocation] = useState('');
  const [type, setType] = useState('');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchJobs = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const params = { page, limit: PAGE_LIMIT };
      if (q.trim()) params.q = q.trim();
      if (department) params.department = department;
      if (location) params.location = location;
      if (type) params.type = type;

      const { data } = await getPublicJobs(params);
      const list = data?.jobs || [];
      setJobs(list);
      setTotal(data?.total ?? list.length);
      setPages(data?.pages ?? 1);
      if (Array.isArray(data?.departments)) {
        setDepartments(data.departments);
      }

      // Accumulate unique locations seen so dropdown stays helpful even while filtering
      const nextLocs = list.map((j) => j.location?.trim()).filter(Boolean);
      if (nextLocs.length > 0) {
        setKnownLocations((prev) => Array.from(new Set([...prev, ...nextLocs])).sort());
      }
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [page, q, department, location, type]);

  useEffect(() => {
    fetchJobs();
  }, [fetchJobs]);

  const handleResetFilters = () => {
    setQ('');
    setDepartment('');
    setLocation('');
    setType('');
    setPage(1);
  };

  const hasActiveFilters = Boolean(q.trim() || department || location || type);

  const handleDepartmentShortcut = (dept) => {
    setDepartment(dept);
    setPage(1);
    const el = document.getElementById('open-positions');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div>
      <PageMeta
        title="Careers"
        description="Explore open positions at HireFlow, filter by department, location, or employment type, and apply directly."
      />

      <CareersHero openCount={hasActiveFilters ? jobs.length : total} departments={departments} />

      <section id="open-positions" className="py-14 sm:py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <SectionHeading
              eyebrow="Open Positions"
              title="Explore Current Opportunities"
              subtitle="All positions below are live requisitions managed directly inside HireFlow."
              align="left"
            />
            {!loading && !error && (
              <p className="text-xs font-semibold text-slate-500">
                Showing {jobs.length} of {total} open {total === 1 ? 'role' : 'roles'}
              </p>
            )}
          </div>

          {/* Search & Filters Bar */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3 lg:space-y-0 lg:flex lg:items-center lg:gap-3">
            <JobSearch
              value={q}
              onChange={(val) => {
                setQ(val);
                setPage(1);
              }}
            />
            <JobFilters
              department={department}
              onDepartmentChange={(val) => {
                setDepartment(val);
                setPage(1);
              }}
              location={location}
              onLocationChange={(val) => {
                setLocation(val);
                setPage(1);
              }}
              type={type}
              onTypeChange={(val) => {
                setType(val);
                setPage(1);
              }}
              departments={departments}
              locations={knownLocations}
              hasActiveFilters={hasActiveFilters}
              onReset={handleResetFilters}
            />
          </div>

          {/* Job Grid / States */}
          {loading ? (
            <CardSkeleton count={4} />
          ) : error ? (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center space-y-3">
              <p className="text-sm font-semibold text-rose-800">{error}</p>
              <Button variant="secondary" size="sm" onClick={fetchJobs}>
                <RefreshCw className="h-3.5 w-3.5" />
                Retry Loading Jobs
              </Button>
            </div>
          ) : jobs.length === 0 ? (
            <EmptyState
              icon={Briefcase}
              title={hasActiveFilters ? 'No matching open roles found' : 'No open positions available right now'}
              description={
                hasActiveFilters
                  ? 'Try adjusting your search keywords, department, location, or employment type.'
                  : 'Please check back soon or reach out via our Contact page.'
              }
              action={
                hasActiveFilters ? (
                  <Button variant="secondary" size="sm" onClick={handleResetFilters}>
                    Reset All Filters
                  </Button>
                ) : (
                  <Button to="/contact" variant="primary" size="sm">
                    Contact Recruitment Team
                  </Button>
                )
              }
            />
          ) : (
            <div className="space-y-6">
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                {jobs.map((job) => (
                  <JobCard key={job._id} job={job} />
                ))}
              </div>
              <div className="rounded-xl border border-slate-200 bg-white">
                <Pagination page={page} pages={pages} total={total} onPageChange={setPage} />
              </div>
            </div>
          )}
        </div>
      </section>

      <BenefitsSection
        departments={departments}
        selectedDepartment={department}
        onSelectDepartment={handleDepartmentShortcut}
      />

      <RecruitmentProcess />
    </div>
  );
}
