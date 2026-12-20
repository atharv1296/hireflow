import { useState } from 'react';
import { AlertCircle, CheckCircle2, FileText, Lock, Sparkles, Upload } from 'lucide-react';
import { getErrorMessage } from '../../api/axios';
import { parsePublicResume, submitPublicApplication } from '../../api/applications';
import { useToast } from '../../context/ToastContext';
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
} from '../../utils/validators';
import { FieldFeedback, getFieldClass } from '../ui/FormField';

export default function ApplicationForm({ job, onSuccess }) {
  const toast = useToast();
  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    skills: '',
    education: '',
    experience: '',
    currentCompany: '',
    currentSalary: '',
    expectedSalary: '',
    noticePeriod: '',
    coverNote: '',
  });
  const [resume, setResume] = useState(null);
  const [touched, setTouched] = useState({});
  const [serverErrors, setServerErrors] = useState({});
  const [parsing, setParsing] = useState(false);
  const [parseNote, setParseNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [apiError, setApiError] = useState('');

  const clientErrors = {
    resume: validatePdfFile(resume, { required: true }),
    name: validatePersonName(form.name, { label: 'Full name', min: 2, max: 100 }),
    email: validateEmail(form.email),
    phone: validateIndianPhone(form.phone, { required: true }),
    experience: validateNonNegativeNumber(form.experience, { label: 'Experience', required: false, min: 0, max: 60 }),
    education: validateOptionalText(form.education, { label: 'Education', max: 500 }),
    currentCompany: validateOptionalText(form.currentCompany, { label: 'Current company', max: 120 }),
    currentSalary: validateNonNegativeNumber(form.currentSalary, { label: 'Current salary', required: false }),
    expectedSalary: validateNonNegativeNumber(form.expectedSalary, { label: 'Expected salary', required: false }),
    noticePeriod: validateNoticePeriod(form.noticePeriod, { required: false }),
    coverNote: validateOptionalText(form.coverNote, { label: 'Cover note', max: 2000 }),
  };

  const errors = Object.keys(clientErrors).reduce(
    (acc, key) => ({ ...acc, [key]: clientErrors[key] || serverErrors[key] || '' }),
    {}
  );

  const canSubmit = Object.values(clientErrors).every((msg) => !msg);

  const handleFieldChange = (field) => (e) => {
    const val = e.target.value;
    setForm((prev) => ({ ...prev, [field]: val }));
    setServerErrors((prev) => ({ ...prev, [field]: '' }));
    setApiError('');
  };

  const handleBlur = (field) => () => {
    setTouched((prev) => ({ ...prev, [field]: true }));
  };

  const handleResumeChange = async (e) => {
    const file = e.target.files?.[0] || null;
    setTouched((prev) => ({ ...prev, resume: true }));
    setApiError('');
    setParseNote('');
    setServerErrors((prev) => ({ ...prev, resume: '' }));

    const fileError = validatePdfFile(file, { required: true });
    if (fileError) {
      toast.error(fileError);
      e.target.value = '';
      setResume(null);
      return;
    }

    setResume(file);

    try {
      setParsing(true);
      const fd = new FormData();
      fd.append('resume', file);
      const { data } = await parsePublicResume(fd);
      const ext = data?.extracted;
      const meta = data?.meta || {};

      if (ext) {
        setForm((prev) => ({
          ...prev,
          name: ext.name || prev.name,
          email: ext.email || prev.email,
          phone: ext.phone || prev.phone,
          skills: Array.isArray(ext.skills) && ext.skills.length > 0 ? ext.skills.join(', ') : prev.skills,
          education: ext.education || prev.education,
          experience:
            ext.experience !== '' && ext.experience !== null && ext.experience !== undefined
              ? String(ext.experience)
              : prev.experience,
        }));

        // Surface immediate visual verification for auto-filled fields
        setTouched((prev) => ({
          ...prev,
          ...(ext.name ? { name: true } : {}),
          ...(ext.email ? { email: true } : {}),
          ...(ext.phone ? { phone: true } : {}),
          ...(ext.education ? { education: true } : {}),
          ...(ext.experience !== '' && ext.experience !== null && ext.experience !== undefined
            ? { experience: true }
            : {}),
        }));
        setServerErrors({});

        if (meta.warnings?.length) {
          setParseNote(meta.warnings.join(' '));
        } else if (meta.textExtracted) {
          setParseNote(
            'Details extracted from your PDF resume. Please review and verify each field before submitting.'
          );
        }

        if (meta.textExtracted) {
          toast.success('Resume parsed — verify extracted fields below');
        } else {
          toast.info('PDF uploaded. Enter your details manually if text was not selectable.');
        }
      }
    } catch (err) {
      if (err?.response?.status === 400) {
        const msg = getErrorMessage(err, 'Uploaded file is not a valid PDF document.');
        setServerErrors((prev) => ({ ...prev, resume: msg }));
        toast.error(msg);
        e.target.value = '';
        setResume(null);
      } else {
        setParseNote('Resume attached. Please verify your details below to complete the application.');
      }
    } finally {
      setParsing(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setTouched({
      resume: true,
      name: true,
      email: true,
      phone: true,
      experience: true,
      education: true,
      currentCompany: true,
      currentSalary: true,
      expectedSalary: true,
      noticePeriod: true,
      coverNote: true,
    });
    setApiError('');

    if (!canSubmit) {
      toast.error('Please review the highlighted fields before submitting.');
      return;
    }

    try {
      setSubmitting(true);
      setUploadProgress(30);
      const parsedPhone = parseIndianPhone(form.phone, { required: true });

      const fd = new FormData();
      fd.append('job', job._id);
      fd.append('name', collapseSpaces(form.name));
      fd.append('email', normalizeEmail(form.email));
      fd.append('phone', parsedPhone.normalized);
      fd.append('skills', form.skills.trim());
      fd.append('education', form.education.trim());
      if (form.experience !== '') fd.append('experience', form.experience);
      if (form.currentCompany.trim()) fd.append('currentCompany', form.currentCompany.trim());
      if (form.currentSalary !== '') fd.append('currentSalary', form.currentSalary);
      if (form.expectedSalary !== '') fd.append('expectedSalary', form.expectedSalary);
      if (form.noticePeriod.trim()) fd.append('noticePeriod', form.noticePeriod.trim());
      if (form.coverNote.trim()) fd.append('coverNote', form.coverNote.trim());
      if (resume) fd.append('resume', resume);

      setUploadProgress(65);
      const { data } = await submitPublicApplication(fd);
      setUploadProgress(100);
      toast.success('Application submitted successfully!');
      onSuccess?.(data.application, job);
    } catch (err) {
      const msg = getErrorMessage(err);
      setApiError(msg);
      const apiFields = extractApiFieldErrors(err);
      if (Object.keys(apiFields).length > 0) setServerErrors(apiFields);
      toast.error(msg);
      setUploadProgress(0);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-6">
      {apiError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
          <div>
            <p className="font-semibold">Unable to submit application</p>
            <p className="mt-0.5 text-xs">{apiError}</p>
          </div>
        </div>
      )}

      {/* Resume Upload + Smart Autofill */}
      <div
        className={`rounded-2xl border border-dashed p-5 space-y-3 ${
          touched.resume && errors.resume
            ? 'border-rose-400 bg-rose-50/40'
            : resume
              ? 'border-emerald-300 bg-emerald-50/30'
              : 'border-slate-300 bg-slate-50/70'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <label htmlFor="apply-resume" className="text-sm font-bold text-[#0A192F]">
              Resume (PDF only, max 5 MB) *
            </label>
            <p className="text-xs text-slate-600">
              Upload your PDF to pre-fill contact info, skills, and experience for quick review.
            </p>
          </div>
          {resume && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-semibold text-emerald-700">
              <FileText className="h-3.5 w-3.5" />
              {resume.name} ({Math.round(resume.size / 1024)} KB)
            </span>
          )}
        </div>

        <label
          htmlFor="apply-resume"
          className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3.5 text-xs font-semibold text-slate-700 shadow-xs transition hover:border-blue-400 hover:text-blue-700"
        >
          <Upload className="h-4 w-4 text-blue-600" />
          {parsing ? 'Reading PDF resume...' : resume ? 'Replace PDF Resume' : 'Choose PDF Resume'}
        </label>
        <input
          id="apply-resume"
          type="file"
          accept=".pdf,application/pdf"
          onChange={handleResumeChange}
          className="sr-only"
        />

        <FieldFeedback
          error={errors.resume}
          valid={!errors.resume && Boolean(resume)}
          touched={touched.resume}
          validText="Valid PDF resume ready for upload"
        />

        {parseNote && (
          <div className="flex items-start gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-800">
            <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-600" />
            <span>{parseNote}</span>
          </div>
        )}
      </div>

      {/* Candidate Basic Info */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label htmlFor="apply-name" className="label-text">
            Full Name *
          </label>
          <input
            id="apply-name"
            type="text"
            value={form.name}
            onChange={handleFieldChange('name')}
            onBlur={handleBlur('name')}
            className={getFieldClass({ error: errors.name, touched: touched.name })}
            placeholder="Priya Deshmukh"
          />
          <FieldFeedback
            error={errors.name}
            valid={!errors.name && Boolean(form.name.trim())}
            touched={touched.name}
            validText="Valid name"
          />
        </div>

        <div>
          <label htmlFor="apply-email" className="label-text">
            Email Address *
          </label>
          <input
            id="apply-email"
            type="email"
            value={form.email}
            onChange={handleFieldChange('email')}
            onBlur={handleBlur('email')}
            className={getFieldClass({ error: errors.email, touched: touched.email })}
            placeholder="priya@example.com"
          />
          <FieldFeedback
            error={errors.email}
            valid={!errors.email && Boolean(form.email.trim())}
            touched={touched.email}
            validText="Valid email address"
          />
        </div>

        <div>
          <label htmlFor="apply-phone" className="label-text">
            Mobile Number (India) *
          </label>
          <input
            id="apply-phone"
            type="tel"
            value={form.phone}
            onChange={handleFieldChange('phone')}
            onBlur={handleBlur('phone')}
            className={getFieldClass({ error: errors.phone, touched: touched.phone })}
            placeholder="+91 98765 43210"
          />
          <FieldFeedback
            error={errors.phone}
            valid={!errors.phone && Boolean(form.phone.trim())}
            touched={touched.phone}
            validText="Valid 10-digit Indian mobile number"
            hint="10 digits starting with 6–9 (optional +91 or 91 prefix)"
          />
        </div>

        <div>
          <label htmlFor="apply-skills" className="label-text">
            Key Skills (comma-separated)
          </label>
          <input
            id="apply-skills"
            type="text"
            value={form.skills}
            onChange={handleFieldChange('skills')}
            className="input-field"
            placeholder="React, Node.js, MongoDB, Express"
          />
        </div>

        <div>
          <label htmlFor="apply-experience" className="label-text">
            Total Experience (Years)
          </label>
          <input
            id="apply-experience"
            type="number"
            min={0}
            max={60}
            step="0.5"
            value={form.experience}
            onChange={handleFieldChange('experience')}
            onBlur={handleBlur('experience')}
            className={getFieldClass({ error: errors.experience, touched: touched.experience })}
            placeholder="2"
          />
          <FieldFeedback error={errors.experience} touched={touched.experience} />
        </div>

        <div>
          <label htmlFor="apply-education" className="label-text">
            Education / Highest Qualification
          </label>
          <input
            id="apply-education"
            type="text"
            value={form.education}
            onChange={handleFieldChange('education')}
            onBlur={handleBlur('education')}
            className={getFieldClass({ error: errors.education, touched: touched.education })}
            placeholder="B.Tech in Computer Science"
          />
          <FieldFeedback error={errors.education} touched={touched.education} />
        </div>

        <div>
          <label htmlFor="apply-company" className="label-text">
            Current Company
          </label>
          <input
            id="apply-company"
            type="text"
            value={form.currentCompany}
            onChange={handleFieldChange('currentCompany')}
            onBlur={handleBlur('currentCompany')}
            className={getFieldClass({ error: errors.currentCompany, touched: touched.currentCompany })}
            placeholder="Optional"
          />
          <FieldFeedback error={errors.currentCompany} touched={touched.currentCompany} />
        </div>

        <div>
          <label htmlFor="apply-current-salary" className="label-text flex items-center gap-1">
            <span>Current Annual Salary (INR, optional)</span>
            <Lock className="h-3 w-3 text-slate-400" title="Kept confidential" />
          </label>
          <input
            id="apply-current-salary"
            type="number"
            min={0}
            value={form.currentSalary}
            onChange={handleFieldChange('currentSalary')}
            onBlur={handleBlur('currentSalary')}
            className={getFieldClass({ error: errors.currentSalary, touched: touched.currentSalary })}
            placeholder="Optional · Confidential"
          />
          <FieldFeedback
            error={errors.currentSalary}
            touched={touched.currentSalary}
            hint="Kept strictly confidential with HR."
          />
        </div>

        <div>
          <label htmlFor="apply-expected-salary" className="label-text">
            Expected Annual Salary (INR)
          </label>
          <input
            id="apply-expected-salary"
            type="number"
            min={0}
            value={form.expectedSalary}
            onChange={handleFieldChange('expectedSalary')}
            onBlur={handleBlur('expectedSalary')}
            className={getFieldClass({ error: errors.expectedSalary, touched: touched.expectedSalary })}
            placeholder="e.g. 900000"
          />
          <FieldFeedback error={errors.expectedSalary} touched={touched.expectedSalary} />
        </div>

        <div className="sm:col-span-2">
          <label htmlFor="apply-notice" className="label-text">
            Notice Period / Availability
          </label>
          <input
            id="apply-notice"
            type="text"
            list="apply-notice-options"
            value={form.noticePeriod}
            onChange={handleFieldChange('noticePeriod')}
            onBlur={handleBlur('noticePeriod')}
            className={getFieldClass({ error: errors.noticePeriod, touched: touched.noticePeriod })}
            placeholder="e.g. Immediate, 15 days, 30 days, 2 months"
          />
          <datalist id="apply-notice-options">
            {NOTICE_PERIOD_OPTIONS.map((opt) => (
              <option key={opt} value={opt} />
            ))}
          </datalist>
          <FieldFeedback
            error={errors.noticePeriod}
            valid={!errors.noticePeriod && Boolean(form.noticePeriod.trim())}
            touched={touched.noticePeriod}
            validText="Valid notice period"
          />
        </div>

        <div className="sm:col-span-2">
          <div className="flex items-center justify-between">
            <label htmlFor="apply-cover-note" className="label-text">
              Cover Note
            </label>
            <span className="text-[11px] text-slate-400">{form.coverNote.length}/2000</span>
          </div>
          <textarea
            id="apply-cover-note"
            rows={4}
            maxLength={2000}
            value={form.coverNote}
            onChange={handleFieldChange('coverNote')}
            onBlur={handleBlur('coverNote')}
            className={getFieldClass({ error: errors.coverNote, touched: touched.coverNote })}
            placeholder="Share relevant experience, projects, or why this role interests you..."
          />
          <FieldFeedback error={errors.coverNote} touched={touched.coverNote} />
        </div>
      </div>

      {submitting && uploadProgress > 0 && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs font-medium text-blue-700">
            <span>Uploading resume and saving application...</span>
            <span>{uploadProgress}%</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
            <div
              className="h-full bg-blue-600 transition-all duration-300"
              style={{ width: `${uploadProgress}%` }}
            />
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
        <p className="flex items-center gap-1.5 text-xs text-slate-500">
          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
          One application per role per email or mobile number.
        </p>
        <button
          type="submit"
          disabled={submitting || parsing || !canSubmit}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500/30 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {submitting ? 'Submitting Application...' : 'Submit Application'}
        </button>
      </div>
    </form>
  );
}
