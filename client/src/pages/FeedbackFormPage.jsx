import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Star } from 'lucide-react';
import api, { getErrorMessage } from '../api/axios';
import { useToast } from '../context/ToastContext';
import { RECOMMENDATIONS } from '../utils/formatters';
import { FieldFeedback, getFieldClass } from '../components/ui/FormField';
import { extractApiFieldErrors, validateOptionalText } from '../utils/validators';

const RATING_FIELDS = [
  { key: 'technical', label: 'Technical Skills' },
  { key: 'communication', label: 'Communication' },
  { key: 'problemSolving', label: 'Problem Solving' },
  { key: 'cultureFit', label: 'Culture Fit' },
];

export default function FeedbackFormPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();

  const [interview, setInterview] = useState(null);
  const [existingId, setExistingId] = useState(null);
  const [ratings, setRatings] = useState({ technical: 4, communication: 4, problemSolving: 4, cultureFit: 4 });
  const [strengths, setStrengths] = useState('');
  const [weaknesses, setWeaknesses] = useState('');
  const [comments, setComments] = useState('');
  const [recommendation, setRecommendation] = useState('Hire');
  const [touched, setTouched] = useState({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get(`/interviews/${id}`)
      .then(({ data }) => {
        setInterview(data.interview);
        if (data.feedback) {
          setExistingId(data.feedback._id);
          setRatings(data.feedback.ratings);
          setStrengths(data.feedback.strengths || '');
          setWeaknesses(data.feedback.weaknesses || '');
          setComments(data.feedback.comments || '');
          setRecommendation(data.feedback.recommendation || 'Hire');
        }
      })
      .catch((err) => setError(getErrorMessage(err, 'Failed to load interview')))
      .finally(() => setLoading(false));
  }, [id]);

  const overallPreview = (
    (ratings.technical + ratings.communication + ratings.problemSolving + ratings.cultureFit) /
    4
  ).toFixed(2);

  const clientErrors = {
    strengths: validateOptionalText(strengths, { label: 'Strengths', max: 2000 }),
    weaknesses: validateOptionalText(weaknesses, { label: 'Weaknesses', max: 2000 }),
    comments: validateOptionalText(comments, { label: 'Comments', max: 3000 }),
  };
  const canSubmit = Object.values(clientErrors).every((e) => !e);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setTouched({ strengths: true, weaknesses: true, comments: true });
    setError('');
    if (!canSubmit) {
      toast.error('Please review highlighted character limits.');
      return;
    }
    setSubmitting(true);
    try {
      const payload = {
        ratings,
        strengths: strengths.trim(),
        weaknesses: weaknesses.trim(),
        comments: comments.trim(),
        recommendation,
      };
      if (existingId) {
        await api.put(`/feedback/${existingId}`, payload);
        toast.success('Feedback updated');
      } else {
        await api.post(`/interviews/${id}/feedback`, payload);
        toast.success('Feedback submitted');
      }
      navigate(`/interviews/${id}`);
    } catch (err) {
      const msg = getErrorMessage(err, 'Failed to submit feedback');
      const apiFields = extractApiFieldErrors(err);
      setError(Object.values(apiFields)[0] || msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <div className="card p-8 text-sm text-slate-500">Loading feedback form...</div>;
  if (error && !interview) {
    return <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{error}</div>;
  }

  return (
    <div className="max-w-2xl space-y-5">
      <Link to={`/interviews/${id}`} className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900">
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to Interview
      </Link>

      <div className="card p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              {existingId ? 'Edit Interview Scorecard' : 'Submit Interview Feedback'}
            </h2>
            <p className="text-xs text-slate-500">
              {interview?.candidate?.name} · {interview?.round} · {interview?.job?.title}
            </p>
          </div>
          <div className="rounded-lg bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700">
            Score: {overallPreview} / 5
          </div>
        </div>

        {error && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {RATING_FIELDS.map(({ key, label }) => (
              <div key={key} className="rounded-xl border border-slate-200 p-3.5">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-slate-800">{label}</span>
                  <span className="text-xs font-semibold text-indigo-600">{ratings[key]} / 5</span>
                </div>
                <div className="flex gap-1.5">
                  {[1, 2, 3, 4, 5].map((score) => (
                    <button
                      key={score}
                      type="button"
                      onClick={() => setRatings((prev) => ({ ...prev, [key]: score }))}
                      className={`flex-1 flex items-center justify-center gap-1 rounded-lg border py-1.5 text-xs font-semibold transition ${
                        ratings[key] === score
                          ? 'border-indigo-600 bg-indigo-600 text-white'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <Star className={`h-3 w-3 ${ratings[key] === score ? 'fill-white' : 'text-amber-400'}`} />
                      {score}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <div>
            <label className="label-text">Hiring Recommendation *</label>
            <div className="grid grid-cols-3 gap-2">
              {RECOMMENDATIONS.map((rec) => (
                <button
                  key={rec}
                  type="button"
                  onClick={() => setRecommendation(rec)}
                  className={`rounded-lg border py-2 text-xs font-semibold transition ${
                    recommendation === rec
                      ? rec === 'Hire'
                        ? 'border-emerald-600 bg-emerald-600 text-white'
                        : rec === 'No Hire'
                          ? 'border-rose-600 bg-rose-600 text-white'
                          : 'border-amber-500 bg-amber-500 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {rec}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label className="label-text">Strengths</label>
              <span className="text-[11px] text-slate-400">{strengths.length}/2000</span>
            </div>
            <textarea
              rows={2}
              value={strengths}
              onChange={(e) => setStrengths(e.target.value)}
              onBlur={() => setTouched((t) => ({ ...t, strengths: true }))}
              placeholder="Key technical or behavioral strengths..."
              className={getFieldClass({ error: clientErrors.strengths, touched: touched.strengths })}
            />
            <FieldFeedback error={clientErrors.strengths} touched={touched.strengths} />
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label className="label-text">Areas for Improvement / Weaknesses</label>
              <span className="text-[11px] text-slate-400">{weaknesses.length}/2000</span>
            </div>
            <textarea
              rows={2}
              value={weaknesses}
              onChange={(e) => setWeaknesses(e.target.value)}
              onBlur={() => setTouched((t) => ({ ...t, weaknesses: true }))}
              placeholder="Gaps or concerns observed..."
              className={getFieldClass({ error: clientErrors.weaknesses, touched: touched.weaknesses })}
            />
            <FieldFeedback error={clientErrors.weaknesses} touched={touched.weaknesses} />
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label className="label-text">General Comments</label>
              <span className="text-[11px] text-slate-400">{comments.length}/3000</span>
            </div>
            <textarea
              rows={3}
              value={comments}
              onChange={(e) => setComments(e.target.value)}
              onBlur={() => setTouched((t) => ({ ...t, comments: true }))}
              placeholder="Additional context for the hiring team..."
              className={getFieldClass({ error: clientErrors.comments, touched: touched.comments })}
            />
            <FieldFeedback error={clientErrors.comments} touched={touched.comments} />
          </div>

          <div className="flex justify-end gap-2">
            <Link to={`/interviews/${id}`} className="btn-secondary">
              Cancel
            </Link>
            <button type="submit" disabled={submitting || !canSubmit} className="btn-primary">
              {submitting ? 'Submitting...' : existingId ? 'Update Scorecard' : 'Submit Feedback'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
