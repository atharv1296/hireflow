import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Calendar, CheckCircle2, ClipboardCheck, Clock, Edit3, ExternalLink, MapPin, Video, XCircle } from 'lucide-react';
import api, { getErrorMessage } from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { INTERVIEW_MODES, INTERVIEW_ROUNDS, formatDateTime, formatTime, toDateInputValue } from '../utils/formatters';
import Badge from '../components/ui/Badge';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import { FieldFeedback, getFieldClass } from '../components/ui/FormField';
import Modal from '../components/ui/Modal';
import {
  getLocalTodayIso,
  validateDateNotPast,
  validateHttpUrl,
  validateRequiredText,
} from '../utils/validators';

export default function InterviewDetailsPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const toast = useToast();

  const [interview, setInterview] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const [interviewers, setInterviewers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [reschedOpen, setReschedOpen] = useState(false);
  const [reschedForm, setReschedForm] = useState({});
  const [reschedTouched, setReschedTouched] = useState({});
  const [reschedAvail, setReschedAvail] = useState(null);
  const [reschedError, setReschedError] = useState('');
  const [savingResched, setSavingResched] = useState(false);

  const [cancelOpen, setCancelOpen] = useState(false);
  const [acting, setActing] = useState(false);

  const isHrOrAdmin = ['admin', 'hr'].includes(user?.role);

  const loadDetails = async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get(`/interviews/${id}`);
      const iv = data.interview;
      setInterview(iv);
      setFeedback(data.feedback || null);

      const start = new Date(iv.startTime);
      const end = new Date(iv.endTime);
      const pad = (n) => String(n).padStart(2, '0');
      setReschedForm({
        interviewer: iv.interviewer?._id || '',
        round: iv.round,
        mode: iv.mode,
        date: toDateInputValue(start),
        startClock: `${pad(start.getHours())}:${pad(start.getMinutes())}`,
        endClock: `${pad(end.getHours())}:${pad(end.getMinutes())}`,
        meetingLink: iv.meetingLink || '',
        location: iv.location || '',
        notes: iv.notes || '',
      });

      if (isHrOrAdmin) {
        const usersRes = await api.get('/users', { params: { isActive: 'true' } });
        setInterviewers(usersRes.data.users || []);
      }
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load interview details'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDetails();
  }, [id]);

  useEffect(() => {
    if (!reschedOpen || !reschedForm.interviewer || !reschedForm.date) {
      setReschedAvail(null);
      return;
    }
    api
      .get('/interviews/availability', {
        params: {
          interviewer: reschedForm.interviewer,
          date: reschedForm.date,
          duration: 60,
          tzOffsetMinutes: new Date().getTimezoneOffset(),
        },
      })
      .then((res) => setReschedAvail(res.data))
      .catch(() => setReschedAvail(null));
  }, [reschedOpen, reschedForm.interviewer, reschedForm.date]);

  const isAssignedInterviewer = String(interview?.interviewer?._id) === String(user?._id);

  const handleComplete = async () => {
    setActing(true);
    try {
      await api.patch(`/interviews/${id}/complete`, {});
      toast.success('Interview marked as Completed');
      loadDetails();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to complete interview'));
    } finally {
      setActing(false);
    }
  };

  const handleCancel = async () => {
    setActing(true);
    try {
      await api.patch(`/interviews/${id}/cancel`, {});
      toast.success('Interview cancelled');
      setCancelOpen(false);
      loadDetails();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to cancel interview'));
    } finally {
      setActing(false);
    }
  };

  const reschedDateErr = validateDateNotPast(reschedForm.date || '', { label: 'Interview date', required: true });
  const rStart = reschedForm.date && reschedForm.startClock ? new Date(`${reschedForm.date}T${reschedForm.startClock}:00`) : null;
  const rEnd = reschedForm.date && reschedForm.endClock ? new Date(`${reschedForm.date}T${reschedForm.endClock}:00`) : null;
  const reschedStartErr = !reschedForm.startClock
    ? 'Start time is required.'
    : !reschedDateErr && rStart && !Number.isNaN(rStart.getTime()) && rStart.getTime() < Date.now() - 60000
      ? 'Start time cannot be in the past.'
      : '';
  const reschedEndErr = !reschedForm.endClock
    ? 'End time is required.'
    : rStart && rEnd && rEnd <= rStart
      ? 'End time must be after start time.'
      : '';

  const reschedErrors = {
    interviewer: !reschedForm.interviewer ? 'Please select an interviewer.' : '',
    date: reschedDateErr,
    startClock: reschedStartErr,
    endClock: reschedEndErr,
    meetingLink:
      reschedForm.mode === 'Online' && reschedForm.meetingLink
        ? validateHttpUrl(reschedForm.meetingLink, { label: 'Meeting link', required: false })
        : '',
    location:
      reschedForm.mode === 'Offline'
        ? validateRequiredText(reschedForm.location || '', { label: 'Location', min: 2, max: 300 })
        : '',
  };
  const canSaveResched = Object.values(reschedErrors).every((e) => !e);

  const handleReschedule = async (e) => {
    e.preventDefault();
    setReschedTouched({
      interviewer: true,
      date: true,
      startClock: true,
      endClock: true,
      meetingLink: true,
      location: true,
    });
    setReschedError('');
    if (!canSaveResched) {
      setReschedError('Please review the highlighted scheduling fields.');
      return;
    }
    const startTime = new Date(`${reschedForm.date}T${reschedForm.startClock}:00`);
    const endTime = new Date(`${reschedForm.date}T${reschedForm.endClock}:00`);

    setSavingResched(true);
    try {
      await api.put(`/interviews/${id}`, {
        interviewer: reschedForm.interviewer,
        round: reschedForm.round,
        mode: reschedForm.mode,
        meetingLink: reschedForm.mode === 'Online' ? (reschedForm.meetingLink || '').trim() : '',
        location: reschedForm.mode === 'Offline' ? (reschedForm.location || '').trim() : '',
        startTime: startTime.toISOString(),
        endTime: endTime.toISOString(),
        notes: reschedForm.notes,
      });
      toast.success('Interview rescheduled');
      setReschedOpen(false);
      setReschedTouched({});
      loadDetails();
    } catch (err) {
      setReschedError(getErrorMessage(err, 'Failed to reschedule interview'));
    } finally {
      setSavingResched(false);
    }
  };

  if (loading) return <div className="card p-8 text-sm text-slate-500">Loading interview details...</div>;
  if (error) return <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{error}</div>;
  if (!interview) return null;

  return (
    <div className="max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to="/interviews" className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900">
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Interviews
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          {interview.status === 'Scheduled' && (isHrOrAdmin || isAssignedInterviewer) && (
            <button type="button" disabled={acting} onClick={handleComplete} className="btn-primary">
              <CheckCircle2 className="h-4 w-4" />
              Mark Completed
            </button>
          )}
          {interview.status === 'Scheduled' && isHrOrAdmin && (
            <>
              <button type="button" onClick={() => setReschedOpen(true)} className="btn-secondary">
                <Edit3 className="h-4 w-4" />
                Reschedule
              </button>
              <button type="button" onClick={() => setCancelOpen(true)} className="btn-danger">
                <XCircle className="h-4 w-4" />
                Cancel
              </button>
            </>
          )}
          {interview.status === 'Completed' && isAssignedInterviewer && !feedback && (
            <Link to={`/interviews/${interview._id}/feedback`} className="btn-primary">
              <ClipboardCheck className="h-4 w-4" />
              Submit Feedback
            </Link>
          )}
        </div>
      </div>

      <div className="card p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <div className="flex items-center gap-2.5">
              <h2 className="text-xl font-semibold text-slate-900">{interview.round}</h2>
              <Badge value={interview.status} />
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Candidate:{' '}
              <Link to={`/candidates/${interview.candidate?._id}`} className="font-semibold text-indigo-600 hover:underline">
                {interview.candidate?.name}
              </Link>{' '}
              · Role: {interview.job?.title}
            </p>
          </div>
        </div>

        <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 text-sm">
          <div>
            <dt className="text-xs text-slate-500">Interviewer</dt>
            <dd className="mt-0.5 font-medium text-slate-900">
              {interview.interviewer?.name} ({interview.interviewer?.email})
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Date & Time</dt>
            <dd className="mt-0.5 flex items-center gap-1.5 font-medium text-slate-900">
              <Calendar className="h-4 w-4 text-slate-400" />
              {formatDateTime(interview.startTime)} – {formatTime(interview.endTime)}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Mode</dt>
            <dd className="mt-0.5 flex items-center gap-1.5 font-medium text-slate-900">
              {interview.mode === 'Online' ? <Video className="h-4 w-4 text-indigo-500" /> : <MapPin className="h-4 w-4 text-slate-500" />}
              {interview.mode}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">{interview.mode === 'Online' ? 'Meeting Link' : 'Location'}</dt>
            <dd className="mt-0.5 font-medium text-slate-900">
              {interview.mode === 'Online' ? (
                interview.meetingLink ? (
                  <a
                    href={interview.meetingLink}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-indigo-600 hover:underline"
                  >
                    Join Meeting
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                ) : (
                  'Not provided'
                )
              ) : (
                interview.location || 'Not provided'
              )}
            </dd>
          </div>
        </dl>

        {interview.notes && (
          <div className="rounded-lg bg-slate-50 border border-slate-100 p-3.5">
            <p className="text-xs font-semibold text-slate-700 mb-1">Interview Notes</p>
            <p className="text-xs text-slate-600 whitespace-pre-line">{interview.notes}</p>
          </div>
        )}
      </div>

      {/* Feedback Summary */}
      <div className="card p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-semibold text-slate-900">Interview Feedback</h3>
          {feedback && isAssignedInterviewer && (
            <Link to={`/interviews/${interview._id}/feedback`} className="btn-secondary px-3 py-1.5 text-xs">
              Edit Feedback
            </Link>
          )}
        </div>

        {!feedback ? (
          <p className="text-xs text-slate-500">
            {interview.status !== 'Completed'
              ? 'Feedback can be submitted once the interview is marked Completed.'
              : isAssignedInterviewer
                ? 'You have not submitted your scorecard yet.'
                : 'Waiting for interviewer feedback.'}
          </p>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-900">
                Overall Score: {feedback.overallScore} / 5
              </span>
              <Badge value={feedback.recommendation} />
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 text-xs">
              <div className="rounded-lg bg-slate-50 p-3">
                <span className="text-slate-500">Technical</span>
                <p className="mt-1 text-base font-semibold text-slate-900">{feedback.ratings?.technical}/5</p>
              </div>
              <div className="rounded-lg bg-slate-50 p-3">
                <span className="text-slate-500">Communication</span>
                <p className="mt-1 text-base font-semibold text-slate-900">{feedback.ratings?.communication}/5</p>
              </div>
              <div className="rounded-lg bg-slate-50 p-3">
                <span className="text-slate-500">Problem Solving</span>
                <p className="mt-1 text-base font-semibold text-slate-900">{feedback.ratings?.problemSolving}/5</p>
              </div>
              <div className="rounded-lg bg-slate-50 p-3">
                <span className="text-slate-500">Culture Fit</span>
                <p className="mt-1 text-base font-semibold text-slate-900">{feedback.ratings?.cultureFit}/5</p>
              </div>
            </div>
            {feedback.strengths && <p className="text-xs text-slate-700"><strong>Strengths:</strong> {feedback.strengths}</p>}
            {feedback.weaknesses && <p className="text-xs text-slate-700"><strong>Weaknesses:</strong> {feedback.weaknesses}</p>}
            {feedback.comments && <p className="text-xs text-slate-600"><strong>Comments:</strong> {feedback.comments}</p>}
          </div>
        )}
      </div>

      {/* Reschedule Modal */}
      <Modal
        open={reschedOpen}
        onClose={() => {
          setReschedOpen(false);
          setReschedTouched({});
          setReschedError('');
        }}
        title="Reschedule Interview"
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleReschedule} noValidate className="space-y-4">
          {reschedError && (
            <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
              {reschedError}
            </div>
          )}
          <div>
            <label className="label-text">Interviewer *</label>
            <select
              value={reschedForm.interviewer || ''}
              onChange={(e) => setReschedForm((f) => ({ ...f, interviewer: e.target.value }))}
              onBlur={() => setReschedTouched((t) => ({ ...t, interviewer: true }))}
              className={getFieldClass({ error: reschedErrors.interviewer, touched: reschedTouched.interviewer })}
              required
            >
              {interviewers.map((u) => (
                <option key={u._id} value={u._id}>
                  {u.name} ({u.role})
                </option>
              ))}
            </select>
            <FieldFeedback error={reschedErrors.interviewer} touched={reschedTouched.interviewer} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label-text">Round</label>
              <select
                value={reschedForm.round || 'Technical Round'}
                onChange={(e) => setReschedForm((f) => ({ ...f, round: e.target.value }))}
                className="input-field"
              >
                {INTERVIEW_ROUNDS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label-text">Mode</label>
              <select
                value={reschedForm.mode || 'Online'}
                onChange={(e) => setReschedForm((f) => ({ ...f, mode: e.target.value }))}
                className="input-field"
              >
                {INTERVIEW_MODES.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="label-text">Date *</label>
              <input
                type="date"
                min={getLocalTodayIso()}
                value={reschedForm.date || ''}
                onChange={(e) => setReschedForm((f) => ({ ...f, date: e.target.value }))}
                onBlur={() => setReschedTouched((t) => ({ ...t, date: true }))}
                className={getFieldClass({ error: reschedErrors.date, touched: reschedTouched.date })}
                required
              />
              <FieldFeedback error={reschedErrors.date} touched={reschedTouched.date} />
            </div>
            <div>
              <label className="label-text">Start *</label>
              <input
                type="time"
                value={reschedForm.startClock || ''}
                onChange={(e) => setReschedForm((f) => ({ ...f, startClock: e.target.value }))}
                onBlur={() => setReschedTouched((t) => ({ ...t, startClock: true }))}
                className={getFieldClass({ error: reschedErrors.startClock, touched: reschedTouched.startClock })}
                required
              />
              <FieldFeedback error={reschedErrors.startClock} touched={reschedTouched.startClock} />
            </div>
            <div>
              <label className="label-text">End *</label>
              <input
                type="time"
                value={reschedForm.endClock || ''}
                onChange={(e) => setReschedForm((f) => ({ ...f, endClock: e.target.value }))}
                onBlur={() => setReschedTouched((t) => ({ ...t, endClock: true }))}
                className={getFieldClass({ error: reschedErrors.endClock, touched: reschedTouched.endClock })}
                required
              />
              <FieldFeedback error={reschedErrors.endClock} touched={reschedTouched.endClock} />
            </div>
          </div>
          {reschedAvail?.recommendedSlots?.length > 0 && (
            <div className="rounded-lg border border-indigo-100 bg-indigo-50/40 p-3 space-y-1.5">
              <span className="block text-[11px] font-medium text-indigo-900">
                Suggested open slots (click to apply):
              </span>
              <div className="flex flex-wrap gap-1.5">
                {reschedAvail.recommendedSlots.map((slot) => (
                  <button
                    key={slot.startClock}
                    type="button"
                    onClick={() =>
                      setReschedForm((f) => ({ ...f, startClock: slot.startClock, endClock: slot.endClock }))
                    }
                    className="inline-flex items-center gap-1 rounded border border-indigo-200 bg-white px-2 py-1 text-[11px] font-medium text-indigo-700 hover:bg-indigo-50"
                  >
                    <Clock className="h-3 w-3" />
                    {slot.startClock} – {slot.endClock}
                  </button>
                ))}
              </div>
            </div>
          )}
          {reschedForm.mode === 'Online' ? (
            <div>
              <label className="label-text">Meeting Link</label>
              <input
                type="url"
                value={reschedForm.meetingLink || ''}
                onChange={(e) => setReschedForm((f) => ({ ...f, meetingLink: e.target.value }))}
                onBlur={() => setReschedTouched((t) => ({ ...t, meetingLink: true }))}
                className={getFieldClass({ error: reschedErrors.meetingLink, touched: reschedTouched.meetingLink })}
                placeholder="https://meet.google.com/..."
              />
              <FieldFeedback error={reschedErrors.meetingLink} touched={reschedTouched.meetingLink} />
            </div>
          ) : (
            <div>
              <label className="label-text">Location *</label>
              <input
                type="text"
                value={reschedForm.location || ''}
                onChange={(e) => setReschedForm((f) => ({ ...f, location: e.target.value }))}
                onBlur={() => setReschedTouched((t) => ({ ...t, location: true }))}
                className={getFieldClass({ error: reschedErrors.location, touched: reschedTouched.location })}
                required
              />
              <FieldFeedback error={reschedErrors.location} touched={reschedTouched.location} />
            </div>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setReschedOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={savingResched || !canSaveResched} className="btn-primary">
              {savingResched ? 'Saving...' : 'Save Reschedule'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        onConfirm={handleCancel}
        title="Cancel Interview"
        message={`Are you sure you want to cancel ${interview.round} with ${interview.candidate?.name}?`}
        confirmLabel="Cancel Interview"
        danger
        loading={acting}
      />
    </div>
  );
}
