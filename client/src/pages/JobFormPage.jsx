import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import api, { getErrorMessage } from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { JOB_TYPE_LABELS } from '../utils/formatters';
import {
  collapseSpaces,
  extractApiFieldErrors,
  validateNonNegativeNumber,
  validateRequiredText,
} from '../utils/validators';
import { FieldFeedback, getFieldClass } from '../components/ui/FormField';

export default function JobFormPage() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    title: '',
    department: '',
    location: '',
    type: 'full-time',
    description: '',
    skills: '',
    experienceMin: 0,
    experienceMax: '',
    salaryMin: '',
    salaryMax: '',
    openings: 1,
    status: 'draft',
  });
  const [touched, setTouched] = useState({});
  const [serverErrors, setServerErrors] = useState({});
  const [loading, setLoading] = useState(isEdit);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isEdit) return;
    let active = true;
    const fetchJob = async () => {
      try {
        const { data } = await api.get(`/jobs/${id}`);
        if (!active) return;
        const j = data.job;
        setForm({
          title: j.title || '',
          department: j.department || '',
          location: j.location || '',
          type: j.type || 'full-time',
          description: j.description || '',
          skills: (j.skills || []).join(', '),
          experienceMin: j.experienceMin ?? 0,
          experienceMax: j.experienceMax ?? '',
          salaryMin: j.salaryMin ?? '',
          salaryMax: j.salaryMax ?? '',
          openings: j.openings ?? 1,
          status: j.status || 'draft',
        });
      } catch (err) {
        if (active) setError(getErrorMessage(err, 'Failed to load job details'));
      } finally {
        if (active) setLoading(false);
      }
    };
    fetchJob();
    return () => {
      active = false;
    };
  }, [id, isEdit]);

  const sMin = form.salaryMin === '' ? null : Number(form.salaryMin);
  const sMax = form.salaryMax === '' ? null : Number(form.salaryMax);
  const eMin = form.experienceMin === '' ? 0 : Number(form.experienceMin);
  const eMax = form.experienceMax === '' ? null : Number(form.experienceMax);

  const openingsIntErr =
    form.openings === '' || !Number.isInteger(Number(form.openings)) || Number(form.openings) < 1 || Number(form.openings) > 1000
      ? 'Openings must be a whole number between 1 and 1000.'
      : '';

  const expMaxErr =
    validateNonNegativeNumber(form.experienceMax, { label: 'Max experience', required: false, min: 0, max: 60 }) ||
    (eMax !== null && Number.isFinite(eMin) && eMax < eMin
      ? 'Max experience must be greater than or equal to min experience.'
      : '');

  const salaryMaxErr =
    validateNonNegativeNumber(form.salaryMax, { label: 'Maximum salary', required: false }) ||
    (sMin !== null && sMax !== null && Number.isFinite(sMin) && sMax < sMin
      ? 'Maximum salary must be greater than or equal to minimum salary.'
      : '');

  const clientErrors = {
    title: validateRequiredText(form.title, { label: 'Job title', min: 2, max: 120, requireLetter: true }),
    department: validateRequiredText(form.department, { label: 'Department', min: 2, max: 80 }),
    location: validateRequiredText(form.location, { label: 'Location', min: 2, max: 120 }),
    openings: openingsIntErr,
    experienceMin: validateNonNegativeNumber(form.experienceMin, {
      label: 'Min experience',
      required: false,
      min: 0,
      max: 60,
    }),
    experienceMax: expMaxErr,
    salaryMin: validateNonNegativeNumber(form.salaryMin, { label: 'Minimum salary', required: false }),
    salaryMax: salaryMaxErr,
    description: validateRequiredText(form.description, { label: 'Job description', min: 10, max: 5000 }),
  };

  const errors = Object.keys(clientErrors).reduce(
    (acc, key) => ({ ...acc, [key]: clientErrors[key] || serverErrors[key] || '' }),
    {}
  );
  const canSubmit = Object.values(clientErrors).every((e) => !e);

  const handleFieldChange = (field) => (e) => {
    setForm((f) => ({ ...f, [field]: e.target.value }));
    setServerErrors((s) => ({ ...s, [field]: '' }));
    setError('');
  };

  const handleBlur = (field) => () => {
    setTouched((t) => ({ ...t, [field]: true }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setTouched({
      title: true,
      department: true,
      location: true,
      openings: true,
      experienceMin: true,
      experienceMax: true,
      salaryMin: true,
      salaryMax: true,
      description: true,
    });
    setError('');

    if (!canSubmit) {
      toast.error('Please review the highlighted job fields before saving.');
      return;
    }

    const payload = {
      title: collapseSpaces(form.title),
      department: collapseSpaces(form.department),
      location: collapseSpaces(form.location),
      type: form.type,
      description: form.description.trim(),
      skills: form.skills
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      experienceMin: eMin,
      experienceMax: eMax,
      salaryMin: sMin,
      salaryMax: sMax,
      openings: Number(form.openings) || 1,
      ...(!isEdit && user?.role !== 'manager' ? { status: form.status } : {}),
    };

    setSubmitting(true);
    try {
      const res = isEdit ? await api.put(`/jobs/${id}`, payload) : await api.post('/jobs', payload);
      toast.success(isEdit ? 'Job updated successfully' : 'Job created successfully');
      navigate(`/jobs/${res.data.job._id}`);
    } catch (err) {
      const msg = getErrorMessage(err, 'Failed to save job');
      setError(msg);
      const apiFields = extractApiFieldErrors(err);
      if (Object.keys(apiFields).length > 0) setServerErrors(apiFields);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <div className="card p-8 text-sm text-slate-500">Loading job details...</div>;
  }

  return (
    <div className="max-w-3xl space-y-5">
      <Link
        to={isEdit ? `/jobs/${id}` : '/jobs'}
        className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back
      </Link>

      <div className="card p-6">
        <h2 className="text-base font-semibold text-slate-900">
          {isEdit ? 'Edit Job Opening' : user?.role === 'manager' ? 'Request New Job Opening' : 'Create Job Opening'}
        </h2>
        {user?.role === 'manager' && !isEdit && (
          <p className="mt-1 rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-800">
            Job requests submitted by Hiring Managers start in <strong>Draft</strong> status and require HR or Admin approval to go live.
          </p>
        )}

        {error && (
          <div role="alert" className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label htmlFor="job-title" className="label-text">
              Job Title *
            </label>
            <input
              id="job-title"
              type="text"
              value={form.title}
              onChange={handleFieldChange('title')}
              onBlur={handleBlur('title')}
              placeholder="e.g. Senior Backend Engineer"
              className={getFieldClass({ error: errors.title, touched: touched.title })}
              required
            />
            <FieldFeedback
              error={errors.title}
              valid={!errors.title && Boolean(form.title.trim())}
              touched={touched.title}
              validText="Valid job title"
            />
          </div>

          <div>
            <label htmlFor="job-department" className="label-text">
              Department *
            </label>
            <input
              id="job-department"
              type="text"
              value={form.department}
              onChange={handleFieldChange('department')}
              onBlur={handleBlur('department')}
              placeholder="e.g. Engineering"
              className={getFieldClass({ error: errors.department, touched: touched.department })}
              required
            />
            <FieldFeedback error={errors.department} touched={touched.department} />
          </div>

          <div>
            <label htmlFor="job-location" className="label-text">
              Location *
            </label>
            <input
              id="job-location"
              type="text"
              value={form.location}
              onChange={handleFieldChange('location')}
              onBlur={handleBlur('location')}
              placeholder="e.g. Pune / Remote"
              className={getFieldClass({ error: errors.location, touched: touched.location })}
              required
            />
            <FieldFeedback error={errors.location} touched={touched.location} />
          </div>

          <div>
            <label htmlFor="job-type" className="label-text">
              Employment Type
            </label>
            <select
              id="job-type"
              value={form.type}
              onChange={handleFieldChange('type')}
              className="input-field"
            >
              {Object.entries(JOB_TYPE_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="job-openings" className="label-text">
              Number of Openings *
            </label>
            <input
              id="job-openings"
              type="number"
              min={1}
              max={1000}
              value={form.openings}
              onChange={handleFieldChange('openings')}
              onBlur={handleBlur('openings')}
              className={getFieldClass({ error: errors.openings, touched: touched.openings })}
              required
            />
            <FieldFeedback error={errors.openings} touched={touched.openings} />
          </div>

          <div>
            <label htmlFor="job-exp-min" className="label-text">
              Min Experience (Years)
            </label>
            <input
              id="job-exp-min"
              type="number"
              min={0}
              max={60}
              step="0.5"
              value={form.experienceMin}
              onChange={handleFieldChange('experienceMin')}
              onBlur={handleBlur('experienceMin')}
              className={getFieldClass({ error: errors.experienceMin, touched: touched.experienceMin })}
            />
            <FieldFeedback error={errors.experienceMin} touched={touched.experienceMin} />
          </div>

          <div>
            <label htmlFor="job-exp-max" className="label-text">
              Max Experience (Years)
            </label>
            <input
              id="job-exp-max"
              type="number"
              min={0}
              max={60}
              step="0.5"
              value={form.experienceMax}
              onChange={handleFieldChange('experienceMax')}
              onBlur={handleBlur('experienceMax')}
              placeholder="Optional"
              className={getFieldClass({ error: errors.experienceMax, touched: touched.experienceMax })}
            />
            <FieldFeedback error={errors.experienceMax} touched={touched.experienceMax} />
          </div>

          <div>
            <label htmlFor="job-sal-min" className="label-text">
              Minimum Salary (INR)
            </label>
            <input
              id="job-sal-min"
              type="number"
              min={0}
              value={form.salaryMin}
              onChange={handleFieldChange('salaryMin')}
              onBlur={handleBlur('salaryMin')}
              placeholder="e.g. 800000"
              className={getFieldClass({ error: errors.salaryMin, touched: touched.salaryMin })}
            />
            <FieldFeedback error={errors.salaryMin} touched={touched.salaryMin} />
          </div>

          <div>
            <label htmlFor="job-sal-max" className="label-text">
              Maximum Salary (INR)
            </label>
            <input
              id="job-sal-max"
              type="number"
              min={0}
              value={form.salaryMax}
              onChange={handleFieldChange('salaryMax')}
              onBlur={handleBlur('salaryMax')}
              placeholder="e.g. 1500000"
              className={getFieldClass({ error: errors.salaryMax, touched: touched.salaryMax })}
            />
            <FieldFeedback error={errors.salaryMax} touched={touched.salaryMax} />
          </div>

          {!isEdit && user?.role !== 'manager' && (
            <div className="sm:col-span-2">
              <label htmlFor="job-status" className="label-text">
                Initial Status
              </label>
              <select
                id="job-status"
                value={form.status}
                onChange={handleFieldChange('status')}
                className="input-field max-w-xs"
              >
                <option value="draft">Draft</option>
                <option value="open">Open (Publish Immediately)</option>
              </select>
            </div>
          )}

          <div className="sm:col-span-2">
            <label htmlFor="job-skills" className="label-text">
              Required Skills (comma-separated)
            </label>
            <input
              id="job-skills"
              type="text"
              value={form.skills}
              onChange={handleFieldChange('skills')}
              placeholder="Node.js, React, MongoDB, TypeScript"
              className="input-field"
            />
          </div>

          <div className="sm:col-span-2">
            <div className="flex items-center justify-between">
              <label htmlFor="job-desc" className="label-text">
                Job Description *
              </label>
              <span className="text-[11px] text-slate-400">{form.description.trim().length}/5000 (min 10)</span>
            </div>
            <textarea
              id="job-desc"
              rows={5}
              maxLength={5000}
              value={form.description}
              onChange={handleFieldChange('description')}
              onBlur={handleBlur('description')}
              placeholder="Describe responsibilities, expectations, and team context (min 10 characters)..."
              className={getFieldClass({ error: errors.description, touched: touched.description })}
              required
            />
            <FieldFeedback error={errors.description} touched={touched.description} />
          </div>

          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <Link to={isEdit ? `/jobs/${id}` : '/jobs'} className="btn-secondary">
              Cancel
            </Link>
            <button type="submit" disabled={submitting || !canSubmit} className="btn-primary">
              {submitting ? 'Saving...' : isEdit ? 'Update Job' : 'Create Job'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
