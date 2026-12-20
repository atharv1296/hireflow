import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Download, FileText, GitCompare, Plus, Search, Sparkles, Star, Trash2, Users } from 'lucide-react';
import api, { getErrorMessage } from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { APPLICATION_SOURCES, CANDIDATE_STAGES, formatDate } from '../utils/formatters';
import Badge from '../components/ui/Badge';
import EmptyState from '../components/ui/EmptyState';
import { FieldFeedback, getFieldClass } from '../components/ui/FormField';
import Modal from '../components/ui/Modal';
import Pagination from '../components/ui/Pagination';
import { TableSkeleton } from '../components/ui/Skeleton';
import {
  NOTICE_PERIOD_OPTIONS,
  collapseSpaces,
  extractApiFieldErrors,
  normalizeEmail,
  parseIndianPhone,
  validateEmail,
  validateIndianPhone,
  validateNonNegativeNumber,
  validateNoticePeriod,
  validateOptionalText,
  validatePdfFile,
  validatePersonName,
  validateRequiredText,
} from '../utils/validators';

const INITIAL_FORM = {
  name: '',
  email: '',
  phone: '',
  job: '',
  skills: '',
  education: '',
  experience: 0,
  currentCompany: '',
  currentSalary: '',
  expectedSalary: '',
  noticePeriod: '',
  source: 'LinkedIn',
  tags: '',
  inTalentPool: false,
  coverNote: '',
};

export default function CandidatesListPage() {
  const { user } = useAuth();
  const toast = useToast();
  const [searchParams] = useSearchParams();
  const isHrOrAdmin = ['admin', 'hr'].includes(user?.role);
  const canCompare = ['admin', 'hr', 'manager'].includes(user?.role);

  const [candidates, setCandidates] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState({
    q: searchParams.get('q') || '',
    job: searchParams.get('job') || '',
    stage: '',
    source: '',
    minExperience: '',
    minScore: '',
    dateFrom: '',
    dateTo: '',
    inTalentPool: '',
    sortBy: 'createdAt',
    sortOrder: 'desc',
  });
  const [loading, setLoading] = useState(true);

  const [selectedIds, setSelectedIds] = useState([]);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkReason, setBulkReason] = useState('');
  const [bulkTouched, setBulkTouched] = useState(false);
  const [bulkLoading, setBulkLoading] = useState(false);

  const [addOpen, setAddOpen] = useState(false);
  const [form, setForm] = useState(INITIAL_FORM);
  const [addTouched, setAddTouched] = useState({});
  const [addServerErrors, setAddServerErrors] = useState({});
  const [resumeFile, setResumeFile] = useState(null);
  const [parsingResume, setParsingResume] = useState(false);
  const [parseNotice, setParseNotice] = useState(null);
  const [creating, setCreating] = useState(false);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    const qParam = searchParams.get('q');
    const jobParam = searchParams.get('job');
    if (qParam !== null || jobParam !== null) {
      setFilters((prev) => ({
        ...prev,
        ...(qParam !== null ? { q: qParam } : {}),
        ...(jobParam !== null ? { job: jobParam } : {}),
      }));
    }
  }, [searchParams]);

  useEffect(() => {
    api
      .get('/jobs', { params: { limit: 100 } })
      .then((res) => setJobs(res.data.jobs || []))
      .catch(() => {});
  }, []);

  const buildQueryParams = (override = {}) => {
    const params = { page, limit: 15, ...override };
    Object.entries(filters).forEach(([k, v]) => {
      if (v !== '' && v !== null && v !== undefined) {
        params[k] = typeof v === 'string' ? v.trim() : v;
      }
    });
    return params;
  };

  const fetchCandidates = async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/candidates', { params: buildQueryParams() });
      setCandidates(data.candidates || []);
      setTotal(data.total || 0);
      setPages(data.pages || 1);
      setSelectedIds([]);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to load candidates'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCandidates();
  }, [page, filters]);

  const updateFilter = (key, value) => {
    setPage(1);
    setFilters((prev) => ({ ...prev, [key]: value }));
  };

  const toggleSelect = (id) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === candidates.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(candidates.map((c) => c._id));
    }
  };

  const bulkReasonErr = validateRequiredText(bulkReason, { label: 'Rejection reason', min: 3, max: 500 });

  const handleBulkReject = async (e) => {
    e.preventDefault();
    setBulkTouched(true);
    if (bulkReasonErr) {
      toast.error(bulkReasonErr);
      return;
    }
    setBulkLoading(true);
    try {
      const { data } = await api.post('/candidates/bulk-reject', {
        candidateIds: selectedIds,
        rejectionReason: collapseSpaces(bulkReason),
      });
      toast.success(data.message || 'Candidates rejected');
      setBulkOpen(false);
      setBulkReason('');
      setBulkTouched(false);
      fetchCandidates();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Bulk reject failed'));
    } finally {
      setBulkLoading(false);
    }
  };

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      const params = buildQueryParams();
      delete params.page;
      delete params.limit;
      const res = await api.get('/candidates/export', { params, responseType: 'blob' });
      const blob = new Blob([res.data], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'candidates-export.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      toast.success('Candidate CSV exported');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to export CSV'));
    } finally {
      setExporting(false);
    }
  };

  const addClientErrors = {
    resume: validatePdfFile(resumeFile, { required: false }),
    name: validatePersonName(form.name, { label: 'Full name', min: 2, max: 100 }),
    email: validateEmail(form.email),
    phone: validateIndianPhone(form.phone, { required: true }),
    job: !form.job ? 'Please select a job opening.' : '',
    experience: validateNonNegativeNumber(form.experience, { label: 'Experience', required: false, min: 0, max: 60 }),
    currentCompany: validateOptionalText(form.currentCompany, { label: 'Current company', max: 120 }),
    noticePeriod: validateNoticePeriod(form.noticePeriod, { required: false }),
    currentSalary: validateNonNegativeNumber(form.currentSalary, { label: 'Current salary', required: false }),
    expectedSalary: validateNonNegativeNumber(form.expectedSalary, { label: 'Expected salary', required: false }),
    education: validateOptionalText(form.education, { label: 'Education', max: 500 }),
  };
  const addErrors = Object.keys(addClientErrors).reduce(
    (acc, key) => ({ ...acc, [key]: addClientErrors[key] || addServerErrors[key] || '' }),
    {}
  );
  const canAddCandidate = Object.values(addClientErrors).every((e) => !e);

  const handleResumeSelection = async (file) => {
    setAddTouched((t) => ({ ...t, resume: true }));
    setAddServerErrors((s) => ({ ...s, resume: '' }));
    setParseNotice(null);
    if (!file) {
      setResumeFile(null);
      return;
    }

    const fileErr = validatePdfFile(file, { required: false });
    if (fileErr) {
      toast.error(fileErr);
      setResumeFile(null);
      return;
    }

    setResumeFile(file);

    setParsingResume(true);
    try {
      const fd = new FormData();
      fd.append('resume', file);
      const { data } = await api.post('/candidates/parse-resume', fd);
      const ext = data.extracted || {};
      setForm((prev) => ({
        ...prev,
        name: ext.name || prev.name,
        email: ext.email || prev.email,
        phone: ext.phone || prev.phone,
        skills: ext.skills?.length ? ext.skills.join(', ') : prev.skills,
        education: ext.education || prev.education,
        experience: ext.experience !== '' && ext.experience !== undefined ? ext.experience : prev.experience,
      }));
      setParseNotice({
        warnings: data.meta?.warnings || [],
        textExtracted: data.meta?.textExtracted,
      });
      toast.success('Resume parsed — review extracted fields before saving');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Could not parse resume PDF'));
    } finally {
      setParsingResume(false);
    }
  };

  const handleAddCandidate = async (e) => {
    e.preventDefault();
    setAddTouched({
      resume: true,
      name: true,
      email: true,
      phone: true,
      job: true,
      experience: true,
      currentCompany: true,
      noticePeriod: true,
      currentSalary: true,
      expectedSalary: true,
      education: true,
    });
    if (!canAddCandidate) {
      toast.error('Please review the highlighted candidate fields.');
      return;
    }

    const parsedPhone = parseIndianPhone(form.phone, { required: true });
    setCreating(true);
    try {
      const fd = new FormData();
      Object.entries(form).forEach(([key, val]) => {
        if (val !== '' && val !== null && val !== undefined) {
          if (key === 'name') fd.append(key, collapseSpaces(val));
          else if (key === 'email') fd.append(key, normalizeEmail(val));
          else if (key === 'phone') fd.append(key, parsedPhone.normalized);
          else fd.append(key, val);
        }
      });
      if (resumeFile) fd.append('resume', resumeFile);

      await api.post('/candidates', fd);
      toast.success('Candidate added successfully');
      setAddOpen(false);
      setForm(INITIAL_FORM);
      setAddTouched({});
      setAddServerErrors({});
      setResumeFile(null);
      setParseNotice(null);
      fetchCandidates();
    } catch (err) {
      const apiFields = extractApiFieldErrors(err);
      if (Object.keys(apiFields).length > 0) setAddServerErrors(apiFields);
      toast.error(getErrorMessage(err, 'Failed to add candidate'));
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-slate-500">Search, evaluate, filter, and manage candidate applications</p>
        <div className="flex flex-wrap items-center gap-2">
          {canCompare && selectedIds.length >= 2 && (
            <Link to={`/candidates/compare?ids=${selectedIds.join(',')}`} className="btn-secondary">
              <GitCompare className="h-4 w-4 text-indigo-600" />
              Compare ({selectedIds.length})
            </Link>
          )}
          {isHrOrAdmin && selectedIds.length > 0 && (
            <button type="button" onClick={() => setBulkOpen(true)} className="btn-danger">
              <Trash2 className="h-4 w-4" />
              Bulk Reject ({selectedIds.length})
            </button>
          )}
          {isHrOrAdmin && (
            <button type="button" onClick={handleExportCsv} disabled={exporting} className="btn-secondary">
              <Download className="h-4 w-4" />
              {exporting ? 'Exporting...' : 'Export CSV'}
            </button>
          )}
          {isHrOrAdmin && (
            <button
              type="button"
              onClick={() => {
                setAddTouched({});
                setAddServerErrors({});
                setAddOpen(true);
              }}
              className="btn-primary"
            >
              <Plus className="h-4 w-4" />
              Add Candidate
            </button>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="card p-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={filters.q}
            onChange={(e) => updateFilter('q', e.target.value)}
            placeholder="Name, email, phone, skill..."
            className="input-field pl-9"
          />
        </div>
        <select value={filters.job} onChange={(e) => updateFilter('job', e.target.value)} className="input-field">
          <option value="">All Jobs</option>
          {jobs.map((j) => (
            <option key={j._id} value={j._id}>
              {j.title}
            </option>
          ))}
        </select>
        <select value={filters.stage} onChange={(e) => updateFilter('stage', e.target.value)} className="input-field">
          <option value="">All Stages</option>
          {CANDIDATE_STAGES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <select value={filters.source} onChange={(e) => updateFilter('source', e.target.value)} className="input-field">
          <option value="">All Sources</option>
          {APPLICATION_SOURCES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>

        <input
          type="number"
          min={0}
          value={filters.minExperience}
          onChange={(e) => updateFilter('minExperience', e.target.value)}
          placeholder="Min experience (yrs)"
          className="input-field"
        />
        <input
          type="number"
          min={1}
          max={5}
          step="0.5"
          value={filters.minScore}
          onChange={(e) => updateFilter('minScore', e.target.value)}
          placeholder="Min avg score (1-5)"
          className="input-field"
        />
        <select
          value={filters.inTalentPool}
          onChange={(e) => updateFilter('inTalentPool', e.target.value)}
          className="input-field"
        >
          <option value="">All Candidates</option>
          <option value="true">Talent Pool Only</option>
        </select>
        <select
          value={`${filters.sortBy}:${filters.sortOrder}`}
          onChange={(e) => {
            const [sortBy, sortOrder] = e.target.value.split(':');
            setPage(1);
            setFilters((prev) => ({ ...prev, sortBy, sortOrder }));
          }}
          className="input-field"
        >
          <option value="createdAt:desc">Newest First</option>
          <option value="createdAt:asc">Oldest First</option>
          <option value="avgScore:desc">Highest Score</option>
          <option value="experience:desc">Most Experienced</option>
          <option value="name:asc">Name A–Z</option>
        </select>
      </div>

      {loading ? (
        <TableSkeleton rows={6} cols={6} />
      ) : candidates.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No candidates found"
          description="Try adjusting your search criteria or add a candidate."
          action={
            isHrOrAdmin && (
              <button type="button" onClick={() => setAddOpen(true)} className="btn-primary">
                <Plus className="h-4 w-4" />
                Add Candidate
              </button>
            )
          }
        />
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <tr>
                  {canCompare && (
                    <th className="px-4 py-3 w-10">
                      <input
                        type="checkbox"
                        checked={candidates.length > 0 && selectedIds.length === candidates.length}
                        onChange={toggleSelectAll}
                        className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                      />
                    </th>
                  )}
                  <th className="px-4 py-3">Candidate</th>
                  <th className="px-4 py-3">Applied Role</th>
                  <th className="px-4 py-3">Experience & Skills</th>
                  <th className="px-4 py-3">Match</th>
                  <th className="px-4 py-3">Interview</th>
                  <th className="px-4 py-3">Source</th>
                  <th className="px-4 py-3">Stage</th>
                  <th className="px-4 py-3">Applied</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {candidates.map((c) => (
                  <tr key={c._id} className="hover:bg-slate-50/60 transition">
                    {canCompare && (
                      <td className="px-4 py-3.5">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(c._id)}
                          onChange={() => toggleSelect(c._id)}
                          className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                        />
                      </td>
                    )}
                    <td className="px-4 py-3.5">
                      <Link to={`/candidates/${c._id}`} className="font-semibold text-slate-900 hover:text-indigo-600">
                        {c.name}
                      </Link>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="text-xs text-slate-500">{c.email}</p>
                        {c.source === 'Careers Page' && (
                          <span
                            className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                              c.isEmailVerified
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-amber-50 text-amber-700'
                            }`}
                          >
                            {c.isEmailVerified ? 'Verified' : 'Unverified'}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-700">
                      <span className="font-medium">{c.job?.title || '—'}</span>
                      {c.job?.department && <span className="block text-slate-400">{c.job.department}</span>}
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="text-xs font-medium text-slate-700">{c.experience ?? 0} yrs</p>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {(c.skills || []).slice(0, 3).map((s) => (
                          <span key={s} className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600">
                            {s}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-xs font-semibold tabular-nums">
                      {c.match ? (
                        <span
                          title={c.match.explanation}
                          className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                            c.match.matchScore >= 75
                              ? 'bg-emerald-50 text-emerald-700'
                              : c.match.matchScore >= 45
                                ? 'bg-amber-50 text-amber-700'
                                : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {c.match.matchScore}%
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-xs font-semibold tabular-nums">
                      {c.avgScore != null ? (
                        <span className="inline-flex items-center gap-1 text-amber-600">
                          <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                          {c.avgScore}
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600">{c.source}</td>
                    <td className="px-4 py-3.5">
                      <Badge value={c.stage} />
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-500">{formatDate(c.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={page} pages={pages} total={total} onPageChange={setPage} />
        </div>
      )}

      {/* Add Candidate Modal */}
      <Modal
        open={addOpen}
        onClose={() => {
          setAddOpen(false);
          setParseNotice(null);
        }}
        title="Add Candidate"
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleAddCandidate} noValidate className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2 rounded-xl border border-indigo-100 bg-indigo-50/50 p-3.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-900">
                <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
                Upload PDF Resume to Auto-Populate Form
              </span>
              {parsingResume && <span className="text-[11px] font-medium text-indigo-600">Parsing PDF...</span>}
            </div>
            <input
              type="file"
              accept=".pdf,application/pdf"
              onChange={(e) => {
                const file = e.target.files?.[0] || null;
                if (file && validatePdfFile(file, { required: false })) {
                  e.target.value = '';
                }
                handleResumeSelection(file);
              }}
              className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-indigo-600 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white hover:file:bg-indigo-700"
            />
            <FieldFeedback
              error={addErrors.resume}
              valid={!addErrors.resume && Boolean(resumeFile)}
              touched={addTouched.resume}
              validText="Valid PDF file attached"
            />
            {parseNotice && (
              <div className="rounded-lg bg-white border border-indigo-200/80 px-3 py-2 text-[11px] text-slate-700">
                <p className="font-semibold text-indigo-800 flex items-center gap-1">
                  <FileText className="h-3.5 w-3.5" />
                  {parseNotice.textExtracted
                    ? 'Details extracted from PDF — review and correct any field before saving.'
                    : 'No selectable text detected in PDF.'}
                </p>
                {parseNotice.warnings?.map((w) => (
                  <p key={w} className="mt-0.5 text-amber-700">
                    • {w}
                  </p>
                ))}
              </div>
            )}
          </div>

          <div>
            <label className="label-text">Full Name *</label>
            <input
              type="text"
              value={form.name}
              onChange={(e) => {
                setForm((f) => ({ ...f, name: e.target.value }));
                setAddServerErrors((s) => ({ ...s, name: '' }));
              }}
              onBlur={() => setAddTouched((t) => ({ ...t, name: true }))}
              className={getFieldClass({ error: addErrors.name, touched: addTouched.name })}
              required
            />
            <FieldFeedback
              error={addErrors.name}
              valid={!addErrors.name && Boolean(form.name.trim())}
              touched={addTouched.name}
              validText="Valid name"
            />
          </div>
          <div>
            <label className="label-text">Email *</label>
            <input
              type="email"
              value={form.email}
              onChange={(e) => {
                setForm((f) => ({ ...f, email: e.target.value }));
                setAddServerErrors((s) => ({ ...s, email: '' }));
              }}
              onBlur={() => setAddTouched((t) => ({ ...t, email: true }))}
              className={getFieldClass({ error: addErrors.email, touched: addTouched.email })}
              required
            />
            <FieldFeedback
              error={addErrors.email}
              valid={!addErrors.email && Boolean(form.email.trim())}
              touched={addTouched.email}
              validText="Valid email address"
            />
          </div>
          <div>
            <label className="label-text">Mobile Number (India) *</label>
            <input
              type="tel"
              value={form.phone}
              onChange={(e) => {
                setForm((f) => ({ ...f, phone: e.target.value }));
                setAddServerErrors((s) => ({ ...s, phone: '' }));
              }}
              onBlur={() => setAddTouched((t) => ({ ...t, phone: true }))}
              placeholder="+91 98765 43210"
              className={getFieldClass({ error: addErrors.phone, touched: addTouched.phone })}
              required
            />
            <FieldFeedback
              error={addErrors.phone}
              valid={!addErrors.phone && Boolean(form.phone.trim())}
              touched={addTouched.phone}
              validText="Valid 10-digit Indian mobile"
            />
          </div>
          <div>
            <label className="label-text">Job Applied For *</label>
            <select
              value={form.job}
              onChange={(e) => {
                setForm((f) => ({ ...f, job: e.target.value }));
                setAddServerErrors((s) => ({ ...s, job: '' }));
              }}
              onBlur={() => setAddTouched((t) => ({ ...t, job: true }))}
              className={getFieldClass({ error: addErrors.job, touched: addTouched.job })}
              required
            >
              <option value="">Select Job</option>
              {jobs
                .filter((j) => j.status !== 'closed')
                .map((j) => (
                  <option key={j._id} value={j._id}>
                    {j.title} ({j.department})
                  </option>
                ))}
            </select>
            <FieldFeedback error={addErrors.job} touched={addTouched.job} />
          </div>
          <div>
            <label className="label-text">Application Source</label>
            <select
              value={form.source}
              onChange={(e) => setForm((f) => ({ ...f, source: e.target.value }))}
              className="input-field"
            >
              {APPLICATION_SOURCES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label-text">Experience (Years)</label>
            <input
              type="number"
              min={0}
              max={60}
              step="0.5"
              value={form.experience}
              onChange={(e) => setForm((f) => ({ ...f, experience: e.target.value }))}
              onBlur={() => setAddTouched((t) => ({ ...t, experience: true }))}
              className={getFieldClass({ error: addErrors.experience, touched: addTouched.experience })}
            />
            <FieldFeedback error={addErrors.experience} touched={addTouched.experience} />
          </div>
          <div>
            <label className="label-text">Current Company</label>
            <input
              type="text"
              value={form.currentCompany}
              onChange={(e) => setForm((f) => ({ ...f, currentCompany: e.target.value }))}
              onBlur={() => setAddTouched((t) => ({ ...t, currentCompany: true }))}
              className={getFieldClass({ error: addErrors.currentCompany, touched: addTouched.currentCompany })}
            />
            <FieldFeedback error={addErrors.currentCompany} touched={addTouched.currentCompany} />
          </div>
          <div>
            <label className="label-text">Notice Period</label>
            <input
              type="text"
              list="add-candidate-notice-options"
              value={form.noticePeriod}
              onChange={(e) => setForm((f) => ({ ...f, noticePeriod: e.target.value }))}
              onBlur={() => setAddTouched((t) => ({ ...t, noticePeriod: true }))}
              placeholder="e.g. 30 days / Immediate"
              className={getFieldClass({ error: addErrors.noticePeriod, touched: addTouched.noticePeriod })}
            />
            <datalist id="add-candidate-notice-options">
              {NOTICE_PERIOD_OPTIONS.map((opt) => (
                <option key={opt} value={opt} />
              ))}
            </datalist>
            <FieldFeedback error={addErrors.noticePeriod} touched={addTouched.noticePeriod} />
          </div>
          <div>
            <label className="label-text">Current Salary</label>
            <input
              type="number"
              min={0}
              value={form.currentSalary}
              onChange={(e) => setForm((f) => ({ ...f, currentSalary: e.target.value }))}
              onBlur={() => setAddTouched((t) => ({ ...t, currentSalary: true }))}
              className={getFieldClass({ error: addErrors.currentSalary, touched: addTouched.currentSalary })}
            />
            <FieldFeedback error={addErrors.currentSalary} touched={addTouched.currentSalary} />
          </div>
          <div>
            <label className="label-text">Expected Salary</label>
            <input
              type="number"
              min={0}
              value={form.expectedSalary}
              onChange={(e) => setForm((f) => ({ ...f, expectedSalary: e.target.value }))}
              onBlur={() => setAddTouched((t) => ({ ...t, expectedSalary: true }))}
              className={getFieldClass({ error: addErrors.expectedSalary, touched: addTouched.expectedSalary })}
            />
            <FieldFeedback error={addErrors.expectedSalary} touched={addTouched.expectedSalary} />
          </div>
          <div className="sm:col-span-2">
            <label className="label-text">Skills (comma-separated)</label>
            <input
              type="text"
              value={form.skills}
              onChange={(e) => setForm((f) => ({ ...f, skills: e.target.value }))}
              placeholder="React, Node.js, MongoDB"
              className="input-field"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="label-text">Education</label>
            <input
              type="text"
              value={form.education}
              onChange={(e) => setForm((f) => ({ ...f, education: e.target.value }))}
              onBlur={() => setAddTouched((t) => ({ ...t, education: true }))}
              placeholder="e.g. B.Tech Computer Science"
              className={getFieldClass({ error: addErrors.education, touched: addTouched.education })}
            />
            <FieldFeedback error={addErrors.education} touched={addTouched.education} />
          </div>
          <div className="sm:col-span-2">
            <label className="label-text">Tags (comma-separated)</label>
            <input
              type="text"
              value={form.tags}
              onChange={(e) => setForm((f) => ({ ...f, tags: e.target.value }))}
              placeholder="Strong Backend, Immediate Joiner"
              className="input-field"
            />
          </div>
          <div className="sm:col-span-2 flex items-center gap-2">
            <input
              id="talentPool"
              type="checkbox"
              checked={form.inTalentPool}
              onChange={(e) => setForm((f) => ({ ...f, inTalentPool: e.target.checked }))}
              className="rounded border-slate-300 text-indigo-600"
            />
            <label htmlFor="talentPool" className="text-xs font-medium text-slate-700">
              Add candidate to Talent Pool
            </label>
          </div>
          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setAddOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={creating || parsingResume || !canAddCandidate} className="btn-primary">
              {creating ? 'Adding...' : 'Add Candidate'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Bulk Reject Modal */}
      <Modal
        open={bulkOpen}
        onClose={() => {
          setBulkOpen(false);
          setBulkTouched(false);
        }}
        title={`Reject ${selectedIds.length} Selected Candidate(s)`}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleBulkReject} noValidate className="space-y-4">
          <div>
            <label className="label-text">Rejection Reason *</label>
            <textarea
              rows={3}
              value={bulkReason}
              onChange={(e) => setBulkReason(e.target.value)}
              onBlur={() => setBulkTouched(true)}
              placeholder="e.g. Position closed / Did not meet technical criteria"
              className={getFieldClass({ error: bulkReasonErr, touched: bulkTouched })}
              required
            />
            <FieldFeedback error={bulkReasonErr} touched={bulkTouched} />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setBulkOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={bulkLoading || Boolean(bulkReasonErr)} className="btn-danger">
              {bulkLoading ? 'Rejecting...' : 'Confirm Reject'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
