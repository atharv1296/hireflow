import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CalendarPlus,
  Download,
  Edit3,
  Eye,
  FileBadge2,
  Mail,
  MessageSquarePlus,
  Phone,
  Sparkles,
  Star,
  Trash2,
} from 'lucide-react';
import api, { getErrorMessage, openCandidateResume } from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  APPLICATION_SOURCES,
  CANDIDATE_STAGES,
  formatCurrency,
  formatDate,
  formatDateTime,
} from '../utils/formatters';
import Badge from '../components/ui/Badge';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import { FieldFeedback, getFieldClass } from '../components/ui/FormField';
import Modal from '../components/ui/Modal';
import {
  NOTICE_PERIOD_OPTIONS,
  collapseSpaces,
  extractApiFieldErrors,
  getLocalTodayIso,
  normalizeEmail,
  parseIndianPhone,
  validateDateNotPast,
  validateEmail,
  validateIndianPhone,
  validateNonNegativeNumber,
  validateNoticePeriod,
  validateOptionalText,
  validatePdfFile,
  validatePersonName,
  validateRequiredText,
} from '../utils/validators';

export default function CandidateProfilePage() {
  const { id } = useParams();
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const isHrOrAdmin = ['admin', 'hr'].includes(user?.role);

  const [candidate, setCandidate] = useState(null);
  const [activities, setActivities] = useState([]);
  const [interviews, setInterviews] = useState([]);
  const [feedbackData, setFeedbackData] = useState({ feedbacks: [], averageRatings: null });
  const [offers, setOffers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState('overview');

  const [noteText, setNoteText] = useState('');
  const [noteTouched, setNoteTouched] = useState(false);
  const [addingNote, setAddingNote] = useState(false);

  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [rejectionReason, setRejectionReason] = useState('');
  const [rejectTouched, setRejectTouched] = useState(false);

  const [editOpen, setEditOpen] = useState(false);
  const [editForm, setEditForm] = useState({});
  const [editTouched, setEditTouched] = useState({});
  const [editServerErrors, setEditServerErrors] = useState({});
  const [editFile, setEditFile] = useState(null);
  const [savingEdit, setSavingEdit] = useState(false);

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [offerModalOpen, setOfferModalOpen] = useState(false);
  const [offerForm, setOfferForm] = useState({ salary: '', joiningDate: '', expiryDate: '', notes: '' });
  const [offerTouched, setOfferTouched] = useState({});
  const [offerServerErrors, setOfferServerErrors] = useState({});
  const [creatingOffer, setCreatingOffer] = useState(false);

  const loadProfile = async () => {
    setLoading(true);
    setError('');
    try {
      const reqs = [
        api.get(`/candidates/${id}`),
        api.get('/interviews', { params: { candidate: id, limit: 50 } }),
        api.get(`/candidates/${id}/feedback`),
      ];
      if (isHrOrAdmin) {
        reqs.push(api.get('/offers', { params: { candidate: id, limit: 20 } }));
      }
      const [candRes, ivRes, fbRes, offerRes] = await Promise.all(reqs);
      const c = candRes.data.candidate;
      setCandidate(c);
      setActivities(candRes.data.activities || []);
      setInterviews(ivRes.data.interviews || []);
      setFeedbackData(fbRes.data || { feedbacks: [], averageRatings: null });
      if (offerRes) setOffers(offerRes.data.offers || []);

      setEditForm({
        name: c.name || '',
        email: c.email || '',
        phone: c.phone || '',
        education: c.education || '',
        experience: c.experience ?? 0,
        currentCompany: c.currentCompany || '',
        currentSalary: c.currentSalary ?? '',
        expectedSalary: c.expectedSalary ?? '',
        noticePeriod: c.noticePeriod || '',
        source: c.source || 'Other',
        skills: (c.skills || []).join(', '),
        tags: (c.tags || []).join(', '),
        inTalentPool: Boolean(c.inTalentPool),
        coverNote: c.coverNote || '',
      });
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load candidate profile'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProfile();
  }, [id]);

  const handleStageChange = async (nextStage, reason = '') => {
    if (nextStage === 'Rejected' && !reason.trim()) {
      setRejectionReason('');
      setRejectTouched(false);
      setRejectModalOpen(true);
      return;
    }
    try {
      await api.patch(`/candidates/${id}/stage`, { stage: nextStage, rejectionReason: collapseSpaces(reason) });
      toast.success(`Stage updated to ${nextStage}`);
      setRejectModalOpen(false);
      setRejectTouched(false);
      loadProfile();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to update stage'));
    }
  };

  const handleToggleTalentPool = async () => {
    try {
      await api.put(`/candidates/${id}`, { inTalentPool: !candidate.inTalentPool });
      toast.success(!candidate.inTalentPool ? 'Added to Talent Pool' : 'Removed from Talent Pool');
      loadProfile();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to update talent pool'));
    }
  };

  const noteErr = validateRequiredText(noteText, { label: 'Note', min: 2, max: 2000 });

  const handleAddNote = async (e) => {
    e.preventDefault();
    setNoteTouched(true);
    if (noteErr) {
      toast.error(noteErr);
      return;
    }
    setAddingNote(true);
    try {
      await api.post(`/candidates/${id}/notes`, { content: noteText.trim() });
      setNoteText('');
      setNoteTouched(false);
      toast.success('Note added');
      loadProfile();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to add note'));
    } finally {
      setAddingNote(false);
    }
  };

  const editClientErrors = {
    name: validatePersonName(editForm.name || '', { label: 'Full name', min: 2, max: 100 }),
    email: validateEmail(editForm.email || ''),
    phone: validateIndianPhone(editForm.phone || '', { required: true }),
    experience: validateNonNegativeNumber(editForm.experience, { label: 'Experience', required: false, min: 0, max: 60 }),
    currentCompany: validateOptionalText(editForm.currentCompany, { label: 'Current company', max: 120 }),
    noticePeriod: validateNoticePeriod(editForm.noticePeriod, { required: false }),
    currentSalary: validateNonNegativeNumber(editForm.currentSalary, { label: 'Current salary', required: false }),
    expectedSalary: validateNonNegativeNumber(editForm.expectedSalary, { label: 'Expected salary', required: false }),
    education: validateOptionalText(editForm.education, { label: 'Education', max: 500 }),
    resume: validatePdfFile(editFile, { required: false }),
  };
  const editErrors = Object.keys(editClientErrors).reduce(
    (acc, key) => ({ ...acc, [key]: editClientErrors[key] || editServerErrors[key] || '' }),
    {}
  );
  const canSaveEdit = Object.values(editClientErrors).every((e) => !e);

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    setEditTouched({
      name: true,
      email: true,
      phone: true,
      experience: true,
      currentCompany: true,
      noticePeriod: true,
      currentSalary: true,
      expectedSalary: true,
      education: true,
      resume: true,
    });
    if (!canSaveEdit) {
      toast.error('Please review the highlighted candidate fields.');
      return;
    }

    const parsedPhone = parseIndianPhone(editForm.phone, { required: true });
    setSavingEdit(true);
    try {
      const fd = new FormData();
      Object.entries(editForm).forEach(([k, v]) => {
        if (v !== undefined && v !== null) {
          if (k === 'name') fd.append(k, collapseSpaces(v));
          else if (k === 'email') fd.append(k, normalizeEmail(v));
          else if (k === 'phone') fd.append(k, parsedPhone.normalized);
          else fd.append(k, v);
        }
      });
      if (editFile) fd.append('resume', editFile);
      await api.put(`/candidates/${id}`, fd);
      toast.success('Candidate updated');
      setEditOpen(false);
      setEditFile(null);
      setEditTouched({});
      setEditServerErrors({});
      loadProfile();
    } catch (err) {
      const apiFields = extractApiFieldErrors(err);
      if (Object.keys(apiFields).length > 0) setEditServerErrors(apiFields);
      toast.error(getErrorMessage(err, 'Failed to update candidate'));
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await api.delete(`/candidates/${id}`);
      toast.success('Candidate deleted');
      navigate('/candidates');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to delete candidate'));
      setDeleteOpen(false);
    } finally {
      setDeleting(false);
    }
  };

  const offerExpiryErr =
    validateDateNotPast(offerForm.expiryDate, { label: 'Offer expiry date', required: true }) ||
    (offerForm.expiryDate && offerForm.joiningDate && offerForm.expiryDate > offerForm.joiningDate
      ? 'Offer expiry date cannot be after joining date.'
      : '');
  const offerClientErrors = {
    salary: validateNonNegativeNumber(offerForm.salary, { label: 'Offered salary', required: true }),
    joiningDate: validateDateNotPast(offerForm.joiningDate, { label: 'Joining date', required: true }),
    expiryDate: offerExpiryErr,
    notes: validateOptionalText(offerForm.notes, { label: 'Offer notes', max: 2000 }),
  };
  const offerErrors = Object.keys(offerClientErrors).reduce(
    (acc, key) => ({ ...acc, [key]: offerClientErrors[key] || offerServerErrors[key] || '' }),
    {}
  );
  const canCreateOffer = Object.values(offerClientErrors).every((e) => !e);

  const handleCreateOffer = async (e) => {
    e.preventDefault();
    setOfferTouched({ salary: true, joiningDate: true, expiryDate: true, notes: true });
    if (!canCreateOffer) {
      toast.error('Please review the highlighted offer fields.');
      return;
    }

    setCreatingOffer(true);
    try {
      const { data } = await api.post('/offers', {
        candidate: id,
        job: candidate.job?._id,
        salary: Number(offerForm.salary),
        joiningDate: offerForm.joiningDate,
        expiryDate: offerForm.expiryDate,
        notes: offerForm.notes.trim(),
      });
      toast.success('Offer created');
      setOfferModalOpen(false);
      setOfferTouched({});
      setOfferServerErrors({});
      navigate(`/offers/${data.offer._id}`);
    } catch (err) {
      const apiFields = extractApiFieldErrors(err);
      if (Object.keys(apiFields).length > 0) setOfferServerErrors(apiFields);
      toast.error(getErrorMessage(err, 'Failed to create offer'));
    } finally {
      setCreatingOffer(false);
    }
  };

  const handleResume = async (download) => {
    try {
      await openCandidateResume(id, candidate.name, download);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to access resume'));
    }
  };

  if (loading) return <div className="card p-8 text-sm text-slate-500">Loading candidate profile...</div>;
  if (error) return <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{error}</div>;
  if (!candidate) return null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to="/candidates" className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900">
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Candidates
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          {candidate.resumeUrl && (
            <>
              <button type="button" onClick={() => handleResume(false)} className="btn-secondary">
                <Eye className="h-4 w-4" />
                View Resume
              </button>
              <button type="button" onClick={() => handleResume(true)} className="btn-secondary">
                <Download className="h-4 w-4" />
                Download PDF
              </button>
            </>
          )}
          {isHrOrAdmin && (
            <>
              <Link
                to={`/interviews/schedule?candidate=${candidate._id}&job=${candidate.job?._id || ''}`}
                className="btn-primary"
              >
                <CalendarPlus className="h-4 w-4" />
                Schedule Interview
              </Link>
              {candidate.stage === 'Offer' && (
                <button type="button" onClick={() => setOfferModalOpen(true)} className="btn-primary">
                  <FileBadge2 className="h-4 w-4" />
                  Create Offer
                </button>
              )}
              <button type="button" onClick={() => setEditOpen(true)} className="btn-secondary">
                <Edit3 className="h-4 w-4" />
                Edit
              </button>
              <button type="button" onClick={() => setDeleteOpen(true)} className="btn-danger">
                <Trash2 className="h-4 w-4" />
              </button>
            </>
          )}
        </div>
      </div>

      {/* Candidate Summary Card */}
      <div className="card p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-xl font-semibold text-slate-900">{candidate.name}</h2>
              <Badge value={candidate.stage} />
              {candidate.inTalentPool && (
                <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 text-xs font-medium text-indigo-700">
                  <Sparkles className="h-3 w-3" />
                  Talent Pool
                </span>
              )}
              {candidate.avgScore != null && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-xs font-semibold text-amber-700">
                  <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                  {candidate.avgScore} / 5
                </span>
              )}
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-slate-600">
              <span className="flex items-center gap-1.5">
                <Mail className="h-3.5 w-3.5 text-slate-400" />
                {candidate.email}
                <span
                  className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                    candidate.isEmailVerified
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                      : 'border-amber-200 bg-amber-50 text-amber-700'
                  }`}
                >
                  {candidate.isEmailVerified ? 'Email Verified' : 'Pending Verification'}
                </span>
              </span>
              <span className="flex items-center gap-1.5">
                <Phone className="h-3.5 w-3.5 text-slate-400" />
                {candidate.phone}
              </span>
              <span>
                Applied for{' '}
                <Link to={`/jobs/${candidate.job?._id}`} className="font-semibold text-indigo-600 hover:underline">
                  {candidate.job?.title}
                </Link>
              </span>
            </div>
          </div>

          {isHrOrAdmin && (
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={candidate.stage}
                onChange={(e) => handleStageChange(e.target.value)}
                className="input-field w-40 text-xs font-medium"
              >
                {CANDIDATE_STAGES.map((s) => (
                  <option key={s} value={s}>
                    Stage: {s}
                  </option>
                ))}
              </select>
              <button type="button" onClick={handleToggleTalentPool} className="btn-secondary text-xs">
                <Sparkles className="h-3.5 w-3.5" />
                {candidate.inTalentPool ? 'In Talent Pool' : 'Add to Pool'}
              </button>
            </div>
          )}
        </div>

        {candidate.stage === 'Rejected' && candidate.rejectionReason && (
          <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs text-rose-800">
            <strong>Rejection Reason:</strong> {candidate.rejectionReason}
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="border-b border-slate-200 flex gap-6 text-sm">
        {[
          { key: 'overview', label: 'Overview' },
          { key: 'evaluations', label: `Interviews & Feedback (${interviews.length})` },
          { key: 'timeline', label: `Notes & Activity (${(candidate.notes?.length || 0) + activities.length})` },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveTab(tab.key)}
            className={`pb-3 font-medium border-b-2 transition ${
              activeTab === tab.key
                ? 'border-indigo-600 text-indigo-600'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="card p-6 lg:col-span-2 space-y-5">
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">Skills</h3>
              {candidate.skills?.length ? (
                <div className="flex flex-wrap gap-1.5">
                  {candidate.skills.map((s) => (
                    <span key={s} className="rounded-md bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
                      {s}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-500">No skills recorded.</p>
              )}
            </div>

            {candidate.match && (
              <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
                      Candidate-Job Match Analysis
                    </h3>
                    <p className="text-[11px] text-slate-500">{candidate.match.explanation}</p>
                  </div>
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-bold tabular-nums ${
                      candidate.match.matchScore >= 75
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : candidate.match.matchScore >= 45
                          ? 'bg-amber-50 text-amber-700 border border-amber-200'
                          : 'bg-slate-100 text-slate-700 border border-slate-200'
                    }`}
                  >
                    {candidate.match.matchScore}% Match
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 text-[11px]">
                  <div>
                    <span className="font-semibold text-emerald-700">Matched Skills:</span>{' '}
                    {candidate.match.matchedSkills?.length ? candidate.match.matchedSkills.join(', ') : 'None'}
                  </div>
                  <div>
                    <span className="font-semibold text-amber-700">Missing Skills:</span>{' '}
                    {candidate.match.missingSkills?.length ? candidate.match.missingSkills.join(', ') : 'None'}
                  </div>
                </div>
                <p className="text-[10px] text-slate-400">
                  Breakdown: Skills {candidate.match.breakdown?.skillsScore}% (weight {candidate.match.breakdown?.skillsWeight}%) · Experience {candidate.match.breakdown?.experienceScore}% (weight {candidate.match.breakdown?.experienceWeight}%). Advisory only — kept separate from interview ratings.
                </p>
              </div>
            )}

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">Tags</h3>
              {candidate.tags?.length ? (
                <div className="flex flex-wrap gap-1.5">
                  {candidate.tags.map((t) => (
                    <span key={t} className="rounded-full bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 text-xs font-medium text-indigo-700">
                      {t}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-500">No tags assigned.</p>
              )}
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">Cover Note</h3>
              <p className="whitespace-pre-line text-sm text-slate-700">
                {candidate.coverNote || 'No cover note submitted.'}
              </p>
            </div>

            {isHrOrAdmin && offers.length > 0 && (
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">Offers</h3>
                <div className="space-y-2">
                  {offers.map((o) => (
                    <Link
                      key={o._id}
                      to={`/offers/${o._id}`}
                      className="flex items-center justify-between rounded-lg border border-slate-200 p-3 hover:bg-slate-50"
                    >
                      <div>
                        <p className="text-sm font-semibold text-slate-900">{formatCurrency(o.salary)}</p>
                        <p className="text-xs text-slate-500">Joining: {formatDate(o.joiningDate)}</p>
                      </div>
                      <Badge value={o.status} />
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="card p-6 space-y-3 text-xs">
            <h3 className="text-sm font-semibold text-slate-900 border-b border-slate-100 pb-3">Candidate Details</h3>
            <div className="flex justify-between">
              <span className="text-slate-500">Experience</span>
              <span className="font-medium text-slate-900">{candidate.experience ?? 0} yrs</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500 shrink-0">Education</span>
              <span className="font-medium text-slate-900 text-right">{candidate.education || '—'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Current Company</span>
              <span className="font-medium text-slate-900">{candidate.currentCompany || '—'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Notice Period</span>
              <span className="font-medium text-slate-900">{candidate.noticePeriod || '—'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Source</span>
              <span className="font-medium text-slate-900">{candidate.source}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Applied Date</span>
              <span className="font-medium text-slate-900">{formatDate(candidate.createdAt)}</span>
            </div>
            {user?.role !== 'interviewer' && (
              <>
                <div className="flex justify-between">
                  <span className="text-slate-500">Current Salary</span>
                  <span className="font-medium text-slate-900">{formatCurrency(candidate.currentSalary)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Expected Salary</span>
                  <span className="font-medium text-slate-900">{formatCurrency(candidate.expectedSalary)}</span>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {activeTab === 'evaluations' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="card p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900">Interviews</h3>
            {interviews.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">No interviews scheduled yet.</p>
            ) : (
              <div className="space-y-3">
                {interviews.map((iv) => (
                  <Link
                    key={iv._id}
                    to={`/interviews/${iv._id}`}
                    className="block rounded-lg border border-slate-200 p-3.5 hover:bg-slate-50 transition"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900">{iv.round}</span>
                      <Badge value={iv.status} />
                    </div>
                    <p className="mt-1 text-xs text-slate-600">
                      Interviewer: {iv.interviewer?.name} · {iv.mode}
                    </p>
                    <p className="mt-1 text-xs text-slate-400">{formatDateTime(iv.startTime)}</p>
                  </Link>
                ))}
              </div>
            )}
          </div>

          <div className="card p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">Interview Evaluations</h3>
              {feedbackData.averageRatings && (
                <span className="text-xs font-semibold text-indigo-600">
                  Average: {feedbackData.averageRatings.overall} / 5
                </span>
              )}
            </div>

            {feedbackData.feedbacks?.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">No feedback submitted yet.</p>
            ) : (
              <div className="space-y-4">
                {feedbackData.feedbacks.map((fb) => (
                  <div key={fb._id} className="rounded-lg border border-slate-200 p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold text-slate-900">{fb.interviewer?.name}</p>
                        <p className="text-[11px] text-slate-500">
                          {fb.interview?.round} · Overall {fb.overallScore} / 5
                        </p>
                      </div>
                      <Badge value={fb.recommendation} />
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-600 bg-slate-50 rounded-lg p-2.5">
                      <span>Technical: <strong>{fb.ratings?.technical}/5</strong></span>
                      <span>Communication: <strong>{fb.ratings?.communication}/5</strong></span>
                      <span>Problem Solving: <strong>{fb.ratings?.problemSolving}/5</strong></span>
                      <span>Culture Fit: <strong>{fb.ratings?.cultureFit}/5</strong></span>
                    </div>
                    {fb.strengths && <p className="text-xs text-slate-700"><strong>Strengths:</strong> {fb.strengths}</p>}
                    {fb.weaknesses && <p className="text-xs text-slate-700"><strong>Weaknesses:</strong> {fb.weaknesses}</p>}
                    {fb.comments && <p className="text-xs text-slate-600">{fb.comments}</p>}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'timeline' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="card p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900">Internal Notes</h3>
            <form onSubmit={handleAddNote} noValidate className="space-y-2.5">
              <div>
                <textarea
                  rows={3}
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                  onBlur={() => setNoteTouched(true)}
                  placeholder="Add internal evaluation note or comment (min 2 chars)..."
                  className={getFieldClass({ error: noteErr, touched: noteTouched })}
                  required
                />
                <FieldFeedback error={noteErr} touched={noteTouched} />
              </div>
              <div className="flex justify-end">
                <button type="submit" disabled={addingNote || Boolean(noteErr)} className="btn-primary text-xs">
                  <MessageSquarePlus className="h-3.5 w-3.5" />
                  {addingNote ? 'Posting...' : 'Add Note'}
                </button>
              </div>
            </form>

            <div className="space-y-3 pt-2">
              {(candidate.notes || []).length === 0 ? (
                <p className="text-center text-xs text-slate-500 py-4">No internal notes yet.</p>
              ) : (
                [...candidate.notes].reverse().map((n) => (
                  <div key={n._id} className="rounded-lg border border-slate-100 bg-slate-50 p-3">
                    <div className="flex items-center justify-between text-[11px] text-slate-500 mb-1">
                      <span className="font-semibold text-slate-800">{n.author?.name || 'Team Member'}</span>
                      <span>{formatDateTime(n.createdAt)}</span>
                    </div>
                    <p className="text-xs text-slate-700 whitespace-pre-line">{n.content}</p>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="card p-5">
            <h3 className="text-sm font-semibold text-slate-900 mb-4">Activity Timeline</h3>
            {activities.length === 0 ? (
              <p className="text-center text-xs text-slate-500 py-6">No recorded activity yet.</p>
            ) : (
              <ol className="relative border-l border-slate-200 ml-2 space-y-4">
                {activities.map((act) => (
                  <li key={act._id} className="ml-4">
                    <span className="absolute -left-1.5 mt-1 h-3 w-3 rounded-full border-2 border-white bg-indigo-500" />
                    <p className="text-xs font-medium text-slate-800">{act.description}</p>
                    <p className="mt-0.5 text-[11px] text-slate-400">{formatDateTime(act.createdAt)}</p>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>
      )}

      {/* Rejection Reason Modal */}
      <Modal
        open={rejectModalOpen}
        onClose={() => {
          setRejectModalOpen(false);
          setRejectTouched(false);
        }}
        title="Reject Candidate"
        maxWidth="max-w-md"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setRejectTouched(true);
            const reasonErr = validateRequiredText(rejectionReason, {
              label: 'Rejection reason',
              min: 3,
              max: 500,
            });
            if (reasonErr) {
              toast.error(reasonErr);
              return;
            }
            handleStageChange('Rejected', rejectionReason);
          }}
          noValidate
          className="space-y-4"
        >
          <div>
            <label className="label-text">Rejection Reason *</label>
            <textarea
              rows={3}
              value={rejectionReason}
              onChange={(e) => setRejectionReason(e.target.value)}
              onBlur={() => setRejectTouched(true)}
              placeholder="Provide a clear reason (at least 3 characters)..."
              className={getFieldClass({
                error: validateRequiredText(rejectionReason, { label: 'Rejection reason', min: 3, max: 500 }),
                touched: rejectTouched,
              })}
              required
            />
            <FieldFeedback
              error={validateRequiredText(rejectionReason, { label: 'Rejection reason', min: 3, max: 500 })}
              touched={rejectTouched}
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setRejectModalOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button
              type="submit"
              disabled={Boolean(validateRequiredText(rejectionReason, { label: 'Rejection reason', min: 3, max: 500 }))}
              className="btn-danger"
            >
              Confirm Rejection
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit Candidate Modal */}
      <Modal
        open={editOpen}
        onClose={() => {
          setEditOpen(false);
          setEditTouched({});
          setEditServerErrors({});
        }}
        title="Edit Candidate"
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSaveEdit} noValidate className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="label-text">Full Name *</label>
            <input
              type="text"
              value={editForm.name || ''}
              onChange={(e) => {
                setEditForm((f) => ({ ...f, name: e.target.value }));
                setEditServerErrors((s) => ({ ...s, name: '' }));
              }}
              onBlur={() => setEditTouched((t) => ({ ...t, name: true }))}
              className={getFieldClass({ error: editErrors.name, touched: editTouched.name })}
              required
            />
            <FieldFeedback
              error={editErrors.name}
              valid={!editErrors.name && Boolean(editForm.name?.trim())}
              touched={editTouched.name}
              validText="Valid name"
            />
          </div>
          <div>
            <label className="label-text">Email *</label>
            <input
              type="email"
              value={editForm.email || ''}
              onChange={(e) => {
                setEditForm((f) => ({ ...f, email: e.target.value }));
                setEditServerErrors((s) => ({ ...s, email: '' }));
              }}
              onBlur={() => setEditTouched((t) => ({ ...t, email: true }))}
              className={getFieldClass({ error: editErrors.email, touched: editTouched.email })}
              required
            />
            <FieldFeedback
              error={editErrors.email}
              valid={!editErrors.email && Boolean(editForm.email?.trim())}
              touched={editTouched.email}
              validText="Valid email address"
            />
          </div>
          <div>
            <label className="label-text">Mobile Number (India) *</label>
            <input
              type="tel"
              value={editForm.phone || ''}
              onChange={(e) => {
                setEditForm((f) => ({ ...f, phone: e.target.value }));
                setEditServerErrors((s) => ({ ...s, phone: '' }));
              }}
              onBlur={() => setEditTouched((t) => ({ ...t, phone: true }))}
              className={getFieldClass({ error: editErrors.phone, touched: editTouched.phone })}
              required
            />
            <FieldFeedback
              error={editErrors.phone}
              valid={!editErrors.phone && Boolean(editForm.phone?.trim())}
              touched={editTouched.phone}
              validText="Valid 10-digit Indian mobile"
            />
          </div>
          <div>
            <label className="label-text">Experience (Years)</label>
            <input
              type="number"
              min={0}
              max={60}
              step="0.5"
              value={editForm.experience ?? 0}
              onChange={(e) => setEditForm((f) => ({ ...f, experience: e.target.value }))}
              onBlur={() => setEditTouched((t) => ({ ...t, experience: true }))}
              className={getFieldClass({ error: editErrors.experience, touched: editTouched.experience })}
            />
            <FieldFeedback error={editErrors.experience} touched={editTouched.experience} />
          </div>
          <div>
            <label className="label-text">Current Company</label>
            <input
              type="text"
              value={editForm.currentCompany || ''}
              onChange={(e) => setEditForm((f) => ({ ...f, currentCompany: e.target.value }))}
              onBlur={() => setEditTouched((t) => ({ ...t, currentCompany: true }))}
              className={getFieldClass({ error: editErrors.currentCompany, touched: editTouched.currentCompany })}
            />
            <FieldFeedback error={editErrors.currentCompany} touched={editTouched.currentCompany} />
          </div>
          <div>
            <label className="label-text">Notice Period</label>
            <input
              type="text"
              list="edit-candidate-notice-options"
              value={editForm.noticePeriod || ''}
              onChange={(e) => setEditForm((f) => ({ ...f, noticePeriod: e.target.value }))}
              onBlur={() => setEditTouched((t) => ({ ...t, noticePeriod: true }))}
              className={getFieldClass({ error: editErrors.noticePeriod, touched: editTouched.noticePeriod })}
            />
            <datalist id="edit-candidate-notice-options">
              {NOTICE_PERIOD_OPTIONS.map((opt) => (
                <option key={opt} value={opt} />
              ))}
            </datalist>
            <FieldFeedback error={editErrors.noticePeriod} touched={editTouched.noticePeriod} />
          </div>
          <div>
            <label className="label-text">Current Salary</label>
            <input
              type="number"
              min={0}
              value={editForm.currentSalary ?? ''}
              onChange={(e) => setEditForm((f) => ({ ...f, currentSalary: e.target.value }))}
              onBlur={() => setEditTouched((t) => ({ ...t, currentSalary: true }))}
              className={getFieldClass({ error: editErrors.currentSalary, touched: editTouched.currentSalary })}
            />
            <FieldFeedback error={editErrors.currentSalary} touched={editTouched.currentSalary} />
          </div>
          <div>
            <label className="label-text">Expected Salary</label>
            <input
              type="number"
              min={0}
              value={editForm.expectedSalary ?? ''}
              onChange={(e) => setEditForm((f) => ({ ...f, expectedSalary: e.target.value }))}
              onBlur={() => setEditTouched((t) => ({ ...t, expectedSalary: true }))}
              className={getFieldClass({ error: editErrors.expectedSalary, touched: editTouched.expectedSalary })}
            />
            <FieldFeedback error={editErrors.expectedSalary} touched={editTouched.expectedSalary} />
          </div>
          <div>
            <label className="label-text">Source</label>
            <select
              value={editForm.source || 'Other'}
              onChange={(e) => setEditForm((f) => ({ ...f, source: e.target.value }))}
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
            <label className="label-text">Replace Resume (PDF)</label>
            <input
              type="file"
              accept=".pdf,application/pdf"
              onChange={(e) => {
                const f = e.target.files?.[0] || null;
                setEditTouched((t) => ({ ...t, resume: true }));
                if (f && validatePdfFile(f, { required: false })) {
                  toast.error(validatePdfFile(f, { required: false }));
                  e.target.value = '';
                  setEditFile(null);
                } else {
                  setEditFile(f);
                }
              }}
              className="block w-full text-xs text-slate-600 file:mr-2 file:rounded-lg file:border-0 file:bg-indigo-50 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-indigo-700"
            />
            <FieldFeedback
              error={editErrors.resume}
              valid={!editErrors.resume && Boolean(editFile)}
              touched={editTouched.resume}
              validText="Valid replacement PDF attached"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="label-text">Skills (comma-separated)</label>
            <input
              type="text"
              value={editForm.skills || ''}
              onChange={(e) => setEditForm((f) => ({ ...f, skills: e.target.value }))}
              className="input-field"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="label-text">Education</label>
            <input
              type="text"
              value={editForm.education || ''}
              onChange={(e) => setEditForm((f) => ({ ...f, education: e.target.value }))}
              onBlur={() => setEditTouched((t) => ({ ...t, education: true }))}
              className={getFieldClass({ error: editErrors.education, touched: editTouched.education })}
            />
            <FieldFeedback error={editErrors.education} touched={editTouched.education} />
          </div>
          <div className="sm:col-span-2">
            <label className="label-text">Tags (comma-separated)</label>
            <input
              type="text"
              value={editForm.tags || ''}
              onChange={(e) => setEditForm((f) => ({ ...f, tags: e.target.value }))}
              className="input-field"
            />
          </div>
          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setEditOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={savingEdit || !canSaveEdit} className="btn-primary">
              {savingEdit ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Create Offer Modal */}
      <Modal
        open={offerModalOpen}
        onClose={() => {
          setOfferModalOpen(false);
          setOfferTouched({});
          setOfferServerErrors({});
        }}
        title="Create Job Offer"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleCreateOffer} noValidate className="space-y-4">
          <div>
            <label className="label-text">Offered Annual Salary *</label>
            <input
              type="number"
              min={0}
              value={offerForm.salary}
              onChange={(e) => {
                setOfferForm((f) => ({ ...f, salary: e.target.value }));
                setOfferServerErrors((s) => ({ ...s, salary: '' }));
              }}
              onBlur={() => setOfferTouched((t) => ({ ...t, salary: true }))}
              placeholder="e.g. 1500000"
              className={getFieldClass({ error: offerErrors.salary, touched: offerTouched.salary })}
              required
            />
            <FieldFeedback error={offerErrors.salary} touched={offerTouched.salary} />
          </div>
          <div>
            <label className="label-text">Joining Date *</label>
            <input
              type="date"
              min={getLocalTodayIso()}
              value={offerForm.joiningDate}
              onChange={(e) => {
                setOfferForm((f) => ({ ...f, joiningDate: e.target.value }));
                setOfferServerErrors((s) => ({ ...s, joiningDate: '' }));
              }}
              onBlur={() => setOfferTouched((t) => ({ ...t, joiningDate: true }))}
              className={getFieldClass({ error: offerErrors.joiningDate, touched: offerTouched.joiningDate })}
              required
            />
            <FieldFeedback error={offerErrors.joiningDate} touched={offerTouched.joiningDate} />
          </div>
          <div>
            <label className="label-text">Offer Expiry Date *</label>
            <input
              type="date"
              min={getLocalTodayIso()}
              max={offerForm.joiningDate || undefined}
              value={offerForm.expiryDate}
              onChange={(e) => {
                setOfferForm((f) => ({ ...f, expiryDate: e.target.value }));
                setOfferServerErrors((s) => ({ ...s, expiryDate: '' }));
              }}
              onBlur={() => setOfferTouched((t) => ({ ...t, expiryDate: true }))}
              className={getFieldClass({ error: offerErrors.expiryDate, touched: offerTouched.expiryDate })}
              required
            />
            <FieldFeedback error={offerErrors.expiryDate} touched={offerTouched.expiryDate} />
          </div>
          <div>
            <label className="label-text">Offer Notes</label>
            <textarea
              rows={2}
              value={offerForm.notes}
              onChange={(e) => setOfferForm((f) => ({ ...f, notes: e.target.value }))}
              onBlur={() => setOfferTouched((t) => ({ ...t, notes: true }))}
              className={getFieldClass({ error: offerErrors.notes, touched: offerTouched.notes })}
            />
            <FieldFeedback error={offerErrors.notes} touched={offerTouched.notes} />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setOfferModalOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={creatingOffer || !canCreateOffer} className="btn-primary">
              {creatingOffer ? 'Creating...' : 'Create Offer'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={handleDelete}
        title="Delete Candidate"
        message={`Delete ${candidate.name} and their associated records? Hired candidates cannot be deleted.`}
        confirmLabel="Delete"
        danger
        loading={deleting}
      />
    </div>
  );
}
