import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, CalendarClock, Clock, Sparkles } from 'lucide-react';
import api, { getErrorMessage } from '../api/axios';
import { useToast } from '../context/ToastContext';
import { INTERVIEW_MODES, INTERVIEW_ROUNDS, formatTime } from '../utils/formatters';
import { FieldFeedback, getFieldClass } from '../components/ui/FormField';
import {
  extractApiFieldErrors,
  getLocalTodayIso,
  validateDateNotPast,
  validateHttpUrl,
  validateOptionalText,
  validateRequiredText,
} from '../utils/validators';

export default function ScheduleInterviewPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const toast = useToast();

  const [candidates, setCandidates] = useState([]);
  const [interviewers, setInterviewers] = useState([]);
  const [duration, setDuration] = useState(60);
  const [availability, setAvailability] = useState(null);
  const [loadingAvail, setLoadingAvail] = useState(false);
  const [form, setForm] = useState({
    candidate: searchParams.get('candidate') || '',
    interviewer: '',
    round: 'Technical Round',
    mode: 'Online',
    date: '',
    startClock: '10:00',
    endClock: '11:00',
    meetingLink: '',
    location: '',
    notes: '',
  });
  const [touched, setTouched] = useState({});
  const [serverErrors, setServerErrors] = useState({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([
      api.get('/candidates', { params: { limit: 200 } }),
      api.get('/users', { params: { isActive: 'true' } }),
    ])
      .then(([candRes, userRes]) => {
        setCandidates(candRes.data.candidates || []);
        setInterviewers(userRes.data.users || []);
      })
      .catch((err) => setError(getErrorMessage(err, 'Failed to load scheduling options')))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!form.interviewer || !form.date) {
      setAvailability(null);
      return;
    }
    let active = true;
    setLoadingAvail(true);
    api
      .get('/interviews/availability', {
        params: {
          interviewer: form.interviewer,
          date: form.date,
          duration,
          tzOffsetMinutes: new Date().getTimezoneOffset(),
        },
      })
      .then((res) => {
        if (active) setAvailability(res.data);
      })
      .catch(() => {
        if (active) setAvailability(null);
      })
      .finally(() => {
        if (active) setLoadingAvail(false);
      });
    return () => {
      active = false;
    };
  }, [form.interviewer, form.date, duration]);

  const selectedCandidate = candidates.find((c) => c._id === form.candidate);

  const dateErr = validateDateNotPast(form.date, { label: 'Interview date', required: true });
  const startDt = form.date && form.startClock ? new Date(`${form.date}T${form.startClock}:00`) : null;
  const endDt = form.date && form.endClock ? new Date(`${form.date}T${form.endClock}:00`) : null;
  const startErr = !form.startClock
    ? 'Start time is required.'
    : !dateErr && startDt && !Number.isNaN(startDt.getTime()) && startDt.getTime() < Date.now() - 60000
      ? 'Start time cannot be in the past.'
      : '';
  const endErr = !form.endClock
    ? 'End time is required.'
    : startDt && endDt && endDt <= startDt
      ? 'End time must be after start time.'
      : '';

  const clientErrors = {
    candidate: !form.candidate ? 'Please select a candidate.' : '',
    interviewer: !form.interviewer ? 'Please assign an active interviewer.' : '',
    date: dateErr,
    startClock: startErr,
    endClock: endErr,
    meetingLink:
      form.mode === 'Online'
        ? validateHttpUrl(form.meetingLink, { label: 'Meeting link', required: true })
        : '',
    location:
      form.mode === 'Offline'
        ? validateRequiredText(form.location, { label: 'Office location', min: 2, max: 300 })
        : '',
    notes: validateOptionalText(form.notes, { label: 'Notes', max: 2000 }),
  };

  const fieldErrors = Object.keys(clientErrors).reduce(
    (acc, key) => ({ ...acc, [key]: clientErrors[key] || serverErrors[key] || '' }),
    {}
  );
  const canSubmit = Object.values(clientErrors).every((e) => !e);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setTouched({
      candidate: true,
      interviewer: true,
      date: true,
      startClock: true,
      endClock: true,
      meetingLink: true,
      location: true,
      notes: true,
    });
    setError('');

    if (!canSubmit) {
      toast.error('Please fix the highlighted scheduling fields.');
      return;
    }

    const startTime = new Date(`${form.date}T${form.startClock}:00`);
    const endTime = new Date(`${form.date}T${form.endClock}:00`);

    setSubmitting(true);
    try {
      const { data } = await api.post('/interviews', {
        candidate: form.candidate,
        job: selectedCandidate?.job?._id || searchParams.get('job') || undefined,
        interviewer: form.interviewer,
        round: form.round,
        mode: form.mode,
        meetingLink: form.mode === 'Online' ? form.meetingLink.trim() : '',
        location: form.mode === 'Offline' ? form.location.trim() : '',
        startTime: startTime.toISOString(),
        endTime: endTime.toISOString(),
        notes: form.notes.trim(),
      });
      toast.success('Interview scheduled successfully');
      navigate(`/interviews/${data.interview._id}`);
    } catch (err) {
      const msg = getErrorMessage(err, 'Failed to schedule interview');
      setError(msg);
      const apiFields = extractApiFieldErrors(err);
      if (Object.keys(apiFields).length > 0) setServerErrors(apiFields);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <div className="card p-8 text-sm text-slate-500">Loading scheduling options...</div>;

  return (
    <div className="max-w-2xl space-y-5">
      <Link to="/interviews" className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900">
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to Interviews
      </Link>

      <div className="card p-6">
        <div className="flex items-center gap-2.5 border-b border-slate-100 pb-4 mb-5">
          <CalendarClock className="h-5 w-5 text-indigo-600" />
          <div>
            <h2 className="text-base font-semibold text-slate-900">Schedule Interview</h2>
            <p className="text-xs text-slate-500">Overlapping interviews for the same interviewer are automatically prevented</p>
          </div>
        </div>

        {error && (
          <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="label-text">Candidate *</label>
            <select
              value={form.candidate}
              onChange={(e) => {
                setForm((f) => ({ ...f, candidate: e.target.value }));
                setServerErrors((s) => ({ ...s, candidate: '' }));
              }}
              onBlur={() => setTouched((t) => ({ ...t, candidate: true }))}
              className={getFieldClass({ error: fieldErrors.candidate, touched: touched.candidate })}
              required
            >
              <option value="">Select Candidate</option>
              {candidates.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.name} — {c.job?.title || 'Job'} ({c.stage})
                </option>
              ))}
            </select>
            <FieldFeedback error={fieldErrors.candidate} touched={touched.candidate} />
          </div>

          <div className="sm:col-span-2">
            <label className="label-text">Assigned Interviewer *</label>
            <select
              value={form.interviewer}
              onChange={(e) => {
                setForm((f) => ({ ...f, interviewer: e.target.value }));
                setServerErrors((s) => ({ ...s, interviewer: '' }));
              }}
              onBlur={() => setTouched((t) => ({ ...t, interviewer: true }))}
              className={getFieldClass({ error: fieldErrors.interviewer, touched: touched.interviewer })}
              required
            >
              <option value="">Select Active Interviewer</option>
              {interviewers.map((u) => (
                <option key={u._id} value={u._id}>
                  {u.name} ({u.role}{u.department ? ` · ${u.department}` : ''})
                </option>
              ))}
            </select>
            <FieldFeedback error={fieldErrors.interviewer} touched={touched.interviewer} />
          </div>

          <div>
            <label className="label-text">Interview Round *</label>
            <select
              value={form.round}
              onChange={(e) => setForm((f) => ({ ...f, round: e.target.value }))}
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
            <label className="label-text">Interview Mode *</label>
            <select
              value={form.mode}
              onChange={(e) => setForm((f) => ({ ...f, mode: e.target.value }))}
              className="input-field"
            >
              {INTERVIEW_MODES.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="label-text">Date *</label>
            <input
              type="date"
              min={getLocalTodayIso()}
              value={form.date}
              onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))}
              onBlur={() => setTouched((t) => ({ ...t, date: true }))}
              className={getFieldClass({ error: fieldErrors.date, touched: touched.date })}
              required
            />
            <FieldFeedback error={fieldErrors.date} touched={touched.date} />
          </div>

          <div>
            <label className="label-text">Duration (for slot suggestions)</label>
            <select
              value={duration}
              onChange={(e) => setDuration(Number(e.target.value))}
              className="input-field"
            >
              <option value={30}>30 minutes</option>
              <option value={45}>45 minutes</option>
              <option value={60}>60 minutes</option>
              <option value={90}>90 minutes</option>
            </select>
          </div>

          {(form.interviewer && form.date) && (
            <div className="sm:col-span-2 rounded-xl border border-indigo-100 bg-indigo-50/40 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-900">
                  <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
                  Interviewer Availability & Recommended Slots
                </span>
                {loadingAvail && <span className="text-[11px] text-indigo-600">Checking schedule...</span>}
              </div>

              {availability && (
                <>
                  {availability.busySlots?.length > 0 && (
                    <div className="text-[11px] text-slate-600">
                      <span className="font-semibold text-rose-700">Busy:</span>{' '}
                      {availability.busySlots
                        .map((b) => `${formatTime(b.startTime)}–${formatTime(b.endTime)} (${b.round})`)
                        .join(' · ')}
                    </div>
                  )}

                  {availability.recommendedSlots?.length > 0 ? (
                    <div className="space-y-1.5">
                      <span className="block text-[11px] font-medium text-slate-600">
                        Click a recommended open slot to fill times:
                      </span>
                      <div className="flex flex-wrap gap-2">
                        {availability.recommendedSlots.map((slot) => (
                          <button
                            key={slot.startClock}
                            type="button"
                            onClick={() =>
                              setForm((f) => ({
                                ...f,
                                startClock: slot.startClock,
                                endClock: slot.endClock,
                              }))
                            }
                            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                              form.startClock === slot.startClock && form.endClock === slot.endClock
                                ? 'border-indigo-600 bg-indigo-600 text-white'
                                : 'border-indigo-200 bg-white text-indigo-700 hover:bg-indigo-50'
                            }`}
                          >
                            <Clock className="h-3 w-3" />
                            {slot.startClock} – {slot.endClock}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <p className="text-[11px] text-amber-700">
                      No available slots remaining in 09:00–18:00 for this date/duration.
                    </p>
                  )}
                </>
              )}
            </div>
          )}

          <div className="sm:col-span-2 grid grid-cols-2 gap-3">
            <div>
              <label className="label-text">Start Time *</label>
              <input
                type="time"
                value={form.startClock}
                onChange={(e) => setForm((f) => ({ ...f, startClock: e.target.value }))}
                onBlur={() => setTouched((t) => ({ ...t, startClock: true }))}
                className={getFieldClass({ error: fieldErrors.startClock, touched: touched.startClock })}
                required
              />
              <FieldFeedback error={fieldErrors.startClock} touched={touched.startClock} />
            </div>
            <div>
              <label className="label-text">End Time *</label>
              <input
                type="time"
                value={form.endClock}
                onChange={(e) => setForm((f) => ({ ...f, endClock: e.target.value }))}
                onBlur={() => setTouched((t) => ({ ...t, endClock: true }))}
                className={getFieldClass({ error: fieldErrors.endClock, touched: touched.endClock })}
                required
              />
              <FieldFeedback error={fieldErrors.endClock} touched={touched.endClock} />
            </div>
          </div>

          {form.mode === 'Online' ? (
            <div className="sm:col-span-2">
              <label className="label-text">Meeting Link *</label>
              <input
                type="url"
                value={form.meetingLink}
                onChange={(e) => {
                  setForm((f) => ({ ...f, meetingLink: e.target.value }));
                  setServerErrors((s) => ({ ...s, meetingLink: '' }));
                }}
                onBlur={() => setTouched((t) => ({ ...t, meetingLink: true }))}
                placeholder="https://meet.google.com/..."
                className={getFieldClass({ error: fieldErrors.meetingLink, touched: touched.meetingLink })}
                required
              />
              <FieldFeedback error={fieldErrors.meetingLink} touched={touched.meetingLink} />
            </div>
          ) : (
            <div className="sm:col-span-2">
              <label className="label-text">Office Location / Room *</label>
              <input
                type="text"
                value={form.location}
                onChange={(e) => setForm((f) => ({ ...f, location: e.target.value }))}
                onBlur={() => setTouched((t) => ({ ...t, location: true }))}
                placeholder="e.g. Conference Room B, 3rd Floor"
                className={getFieldClass({ error: fieldErrors.location, touched: touched.location })}
                required
              />
              <FieldFeedback error={fieldErrors.location} touched={touched.location} />
            </div>
          )}

          <div className="sm:col-span-2">
            <label className="label-text">Notes for Interviewer</label>
            <textarea
              rows={3}
              value={form.notes}
              onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
              onBlur={() => setTouched((t) => ({ ...t, notes: true }))}
              placeholder="Focus areas, candidate context..."
              className={getFieldClass({ error: fieldErrors.notes, touched: touched.notes })}
            />
            <FieldFeedback error={fieldErrors.notes} touched={touched.notes} />
          </div>

          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <Link to="/interviews" className="btn-secondary">
              Cancel
            </Link>
            <button type="submit" disabled={submitting || !canSubmit} className="btn-primary">
              {submitting ? 'Scheduling...' : 'Schedule Interview'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
