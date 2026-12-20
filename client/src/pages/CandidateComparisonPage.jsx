import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, GitCompare, Plus, Star, X } from 'lucide-react';
import api, { getErrorMessage } from '../api/axios';
import { useToast } from '../context/ToastContext';
import { formatCurrency } from '../utils/formatters';
import Badge from '../components/ui/Badge';
import EmptyState from '../components/ui/EmptyState';

export default function CandidateComparisonPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const toast = useToast();

  const idsParam = searchParams.get('ids') || '';
  const selectedIds = idsParam
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const [allCandidates, setAllCandidates] = useState([]);
  const [comparisons, setComparisons] = useState([]);
  const [loading, setLoading] = useState(false);
  const [addId, setAddId] = useState('');

  useEffect(() => {
    api
      .get('/candidates', { params: { limit: 150 } })
      .then((res) => setAllCandidates(res.data.candidates || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (selectedIds.length === 0) {
      setComparisons([]);
      return;
    }
    let active = true;
    setLoading(true);
    api
      .get('/candidates/compare', { params: { ids: selectedIds.join(',') } })
      .then((res) => {
        if (active) setComparisons(res.data.candidates || []);
      })
      .catch((err) => {
        if (active) toast.error(getErrorMessage(err, 'Failed to compare candidates'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [idsParam]);

  const updateIds = (nextIds) => {
    if (nextIds.length === 0) {
      setSearchParams({});
    } else {
      setSearchParams({ ids: nextIds.join(',') });
    }
  };

  const handleAddCandidate = () => {
    if (!addId) return;
    if (selectedIds.includes(addId)) return;
    if (selectedIds.length >= 6) {
      toast.error('You can compare up to 6 candidates at once');
      return;
    }
    updateIds([...selectedIds, addId]);
    setAddId('');
  };

  const handleRemove = (id) => {
    updateIds(selectedIds.filter((x) => x !== id));
  };

  const availableOptions = allCandidates.filter((c) => !selectedIds.includes(c._id));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to="/candidates" className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900">
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Candidates
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={addId}
            onChange={(e) => setAddId(e.target.value)}
            className="input-field w-64"
          >
            <option value="">Add candidate to compare...</option>
            {availableOptions.map((c) => (
              <option key={c._id} value={c._id}>
                {c.name} — {c.job?.title || 'Job'}
              </option>
            ))}
          </select>
          <button type="button" onClick={handleAddCandidate} disabled={!addId} className="btn-primary">
            <Plus className="h-4 w-4" />
            Add
          </button>
        </div>
      </div>

      {loading ? (
        <div className="card p-8 text-sm text-slate-500">Loading side-by-side comparison...</div>
      ) : comparisons.length === 0 ? (
        <EmptyState
          icon={GitCompare}
          title="Select candidates to compare"
          description="Use the selector above or select multiple candidates from the Candidates list to compare skills, experience, salary expectations, matching scores, and interview ratings."
          action={
            <button type="button" onClick={() => navigate('/candidates')} className="btn-primary">
              Browse Candidates
            </button>
          }
        />
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80">
                  <th className="w-44 px-5 py-4 font-semibold text-slate-600 align-top">Attribute</th>
                  {comparisons.map(({ candidate }) => (
                    <th key={candidate._id} className="min-w-[230px] px-4 py-4 align-top border-l border-slate-100">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <Link
                            to={`/candidates/${candidate._id}`}
                            className="text-sm font-semibold text-slate-900 hover:text-indigo-600"
                          >
                            {candidate.name}
                          </Link>
                          <p className="mt-0.5 font-normal text-slate-500">{candidate.email}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemove(candidate._id)}
                          className="rounded p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
                          title="Remove from comparison"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                <tr>
                  <td className="px-5 py-3.5 font-medium text-slate-600 bg-slate-50/40">Applied Role</td>
                  {comparisons.map(({ candidate }) => (
                    <td key={candidate._id} className="px-4 py-3.5 border-l border-slate-100 text-slate-800 font-medium">
                      {candidate.job?.title || '—'}
                      {candidate.job?.department && (
                        <span className="block font-normal text-slate-500">{candidate.job.department}</span>
                      )}
                    </td>
                  ))}
                </tr>

                <tr>
                  <td className="px-5 py-3.5 font-medium text-slate-600 bg-slate-50/40">Current Stage</td>
                  {comparisons.map(({ candidate }) => (
                    <td key={candidate._id} className="px-4 py-3.5 border-l border-slate-100">
                      <Badge value={candidate.stage} />
                    </td>
                  ))}
                </tr>

                <tr>
                  <td className="px-5 py-3.5 font-medium text-slate-600 bg-slate-50/40">Job Match Score</td>
                  {comparisons.map(({ candidate, match }) => (
                    <td key={candidate._id} className="px-4 py-3.5 border-l border-slate-100">
                      {match ? (
                        <div>
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums ${
                              match.matchScore >= 75
                                ? 'bg-emerald-50 text-emerald-700'
                                : match.matchScore >= 45
                                  ? 'bg-amber-50 text-amber-700'
                                  : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {match.matchScore}% Match
                          </span>
                          <p className="mt-1 text-[11px] text-slate-500 leading-snug">{match.explanation}</p>
                        </div>
                      ) : (
                        '—'
                      )}
                    </td>
                  ))}
                </tr>

                <tr>
                  <td className="px-5 py-3.5 font-medium text-slate-600 bg-slate-50/40">Interview Rating</td>
                  {comparisons.map(({ candidate, evaluations }) => (
                    <td key={candidate._id} className="px-4 py-3.5 border-l border-slate-100">
                      {evaluations.averageRatings ? (
                        <div className="space-y-1.5">
                          <div className="flex items-center gap-1 font-semibold text-amber-700">
                            <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                            <span>{evaluations.averageRatings.overall} / 5</span>
                            <span className="font-normal text-slate-500">({evaluations.feedbackCount} review(s))</span>
                          </div>
                          <div className="grid grid-cols-2 gap-1 text-[11px] text-slate-600">
                            <span>Tech: {evaluations.averageRatings.technical}</span>
                            <span>Comm: {evaluations.averageRatings.communication}</span>
                            <span>Problem: {evaluations.averageRatings.problemSolving}</span>
                            <span>Culture: {evaluations.averageRatings.cultureFit}</span>
                          </div>
                          <p className="text-[11px] text-slate-500">
                            Hire: {evaluations.recommendations.Hire} · Hold: {evaluations.recommendations.Hold} · No:{' '}
                            {evaluations.recommendations['No Hire']}
                          </p>
                        </div>
                      ) : (
                        <span className="text-slate-400">No feedback yet</span>
                      )}
                    </td>
                  ))}
                </tr>

                <tr>
                  <td className="px-5 py-3.5 font-medium text-slate-600 bg-slate-50/40">Matched & Missing Skills</td>
                  {comparisons.map(({ candidate, match }) => (
                    <td key={candidate._id} className="px-4 py-3.5 border-l border-slate-100 space-y-2">
                      <div>
                        <span className="block text-[10px] font-semibold uppercase text-emerald-700 mb-1">Matched</span>
                        <div className="flex flex-wrap gap-1">
                          {match?.matchedSkills?.length ? (
                            match.matchedSkills.map((s) => (
                              <span key={s} className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700">
                                {s}
                              </span>
                            ))
                          ) : (
                            <span className="text-slate-400">None</span>
                          )}
                        </div>
                      </div>
                      {match?.missingSkills?.length > 0 && (
                        <div>
                          <span className="block text-[10px] font-semibold uppercase text-amber-700 mb-1">Missing</span>
                          <div className="flex flex-wrap gap-1">
                            {match.missingSkills.map((s) => (
                              <span key={s} className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-700">
                                {s}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </td>
                  ))}
                </tr>

                <tr>
                  <td className="px-5 py-3.5 font-medium text-slate-600 bg-slate-50/40">All Candidate Skills</td>
                  {comparisons.map(({ candidate }) => (
                    <td key={candidate._id} className="px-4 py-3.5 border-l border-slate-100">
                      <div className="flex flex-wrap gap-1">
                        {(candidate.skills || []).length ? (
                          candidate.skills.map((s) => (
                            <span key={s} className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-700">
                              {s}
                            </span>
                          ))
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </div>
                    </td>
                  ))}
                </tr>

                <tr>
                  <td className="px-5 py-3.5 font-medium text-slate-600 bg-slate-50/40">Experience & Education</td>
                  {comparisons.map(({ candidate }) => (
                    <td key={candidate._id} className="px-4 py-3.5 border-l border-slate-100 text-slate-700">
                      <p className="font-medium">{candidate.experience ?? 0} yrs experience</p>
                      <p className="mt-0.5 text-[11px] text-slate-500">{candidate.currentCompany || 'No current company'}</p>
                      {candidate.education && <p className="mt-1 text-[11px] text-slate-600">{candidate.education}</p>}
                    </td>
                  ))}
                </tr>

                <tr>
                  <td className="px-5 py-3.5 font-medium text-slate-600 bg-slate-50/40">Expected Salary & Notice</td>
                  {comparisons.map(({ candidate }) => (
                    <td key={candidate._id} className="px-4 py-3.5 border-l border-slate-100 text-slate-700 tabular-nums">
                      <p className="font-semibold">{formatCurrency(candidate.expectedSalary)}</p>
                      <p className="mt-0.5 text-[11px] text-slate-500">Notice: {candidate.noticePeriod || '—'}</p>
                    </td>
                  ))}
                </tr>

                <tr>
                  <td className="px-5 py-3.5 font-medium text-slate-600 bg-slate-50/40">Interviews Progress</td>
                  {comparisons.map(({ candidate, interviews }) => (
                    <td key={candidate._id} className="px-4 py-3.5 border-l border-slate-100 text-slate-600">
                      {interviews.completed} completed / {interviews.total} total ({interviews.scheduled} scheduled)
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
