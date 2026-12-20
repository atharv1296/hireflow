import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { DragDropContext, Draggable, Droppable } from '@hello-pangea/dnd';
import { RefreshCw, Search, Star } from 'lucide-react';
import api, { getErrorMessage } from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { CANDIDATE_STAGES, formatDate } from '../utils/formatters';
import Badge from '../components/ui/Badge';
import { FieldFeedback, getFieldClass } from '../components/ui/FormField';
import Modal from '../components/ui/Modal';
import { collapseSpaces, validateRequiredText } from '../utils/validators';

export default function PipelinePage() {
  const { user } = useAuth();
  const toast = useToast();
  const canDrag = ['admin', 'hr'].includes(user?.role);

  const [candidates, setCandidates] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [q, setQ] = useState('');
  const [jobFilter, setJobFilter] = useState('');
  const [loading, setLoading] = useState(true);

  const [pendingReject, setPendingReject] = useState(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [rejectTouched, setRejectTouched] = useState(false);
  const [savingReject, setSavingReject] = useState(false);

  const loadBoard = async () => {
    setLoading(true);
    try {
      const params = { limit: 200 };
      if (q.trim()) params.q = q.trim();
      if (jobFilter) params.job = jobFilter;
      const [candRes, jobRes] = await Promise.all([
        api.get('/candidates', { params }),
        jobs.length ? Promise.resolve({ data: { jobs } }) : api.get('/jobs', { params: { limit: 100 } }),
      ]);
      setCandidates(candRes.data.candidates || []);
      if (!jobs.length) setJobs(jobRes.data.jobs || []);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to load pipeline'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBoard();
  }, [q, jobFilter]);

  const commitStageChange = async (candidateId, targetStage, reason = '') => {
    const previous = candidates;
    setCandidates((prev) =>
      prev.map((c) => (c._id === candidateId ? { ...c, stage: targetStage } : c))
    );

    try {
      const { data } = await api.patch(`/candidates/${candidateId}/stage`, {
        stage: targetStage,
        ...(reason ? { rejectionReason: reason } : {}),
      });
      setCandidates((prev) => prev.map((c) => (c._id === candidateId ? data.candidate : c)));
      toast.success(`Moved ${data.candidate.name} to ${targetStage}`);
    } catch (err) {
      setCandidates(previous);
      toast.error(getErrorMessage(err, 'Stage transition blocked'));
    }
  };

  const onDragEnd = (result) => {
    if (!canDrag) return;
    const { destination, source, draggableId } = result;
    if (!destination) return;
    if (destination.droppableId === source.droppableId) return;

    const targetStage = destination.droppableId;
    if (targetStage === 'Rejected') {
      setPendingReject({ candidateId: draggableId, targetStage });
      setRejectionReason('');
      setRejectTouched(false);
      return;
    }

    commitStageChange(draggableId, targetStage);
  };

  const rejectErr = validateRequiredText(rejectionReason, {
    label: 'Rejection reason',
    min: 3,
    max: 500,
  });

  const handleConfirmReject = async (e) => {
    e.preventDefault();
    setRejectTouched(true);
    if (!pendingReject || rejectErr) {
      if (rejectErr) toast.error(rejectErr);
      return;
    }
    setSavingReject(true);
    await commitStageChange(pendingReject.candidateId, pendingReject.targetStage, collapseSpaces(rejectionReason));
    setSavingReject(false);
    setPendingReject(null);
    setRejectTouched(false);
  };

  const columns = CANDIDATE_STAGES.reduce((acc, stage) => {
    acc[stage] = candidates.filter((c) => c.stage === stage);
    return acc;
  }, {});

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Filter candidates..."
              className="input-field pl-9"
            />
          </div>
          <select value={jobFilter} onChange={(e) => setJobFilter(e.target.value)} className="input-field w-full sm:w-56">
            <option value="">All Jobs</option>
            {jobs.map((j) => (
              <option key={j._id} value={j._id}>
                {j.title}
              </option>
            ))}
          </select>
        </div>

        <button type="button" onClick={loadBoard} className="btn-secondary">
          <RefreshCw className="h-4 w-4" />
          Refresh
        </button>
      </div>

      {!canDrag && (
        <div className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs text-slate-600">
          Read-only view: only HR and Admin users can move candidates between stages.
        </div>
      )}

      {loading ? (
        <div className="card p-8 text-sm text-slate-500">Loading pipeline board...</div>
      ) : (
        <DragDropContext onDragEnd={onDragEnd}>
          <div className="flex gap-4 overflow-x-auto pb-4">
            {CANDIDATE_STAGES.map((stage) => (
              <Droppable key={stage} droppableId={stage} isDropDisabled={!canDrag}>
                {(provided, snapshot) => (
                  <div
                    ref={provided.innerRef}
                    {...provided.droppableProps}
                    className={`w-72 shrink-0 rounded-xl border border-slate-200/80 p-3 transition ${
                      snapshot.isDraggingOver ? 'bg-indigo-50/70 border-indigo-300' : 'bg-slate-100/70'
                    }`}
                  >
                    <div className="mb-3 flex items-center justify-between px-1">
                      <Badge value={stage} />
                      <span className="text-xs font-semibold text-slate-500 tabular-nums">{columns[stage].length}</span>
                    </div>

                    <div className="space-y-2.5 min-h-[120px]">
                      {columns[stage].map((c, index) => (
                        <Draggable key={c._id} draggableId={c._id} index={index} isDragDisabled={!canDrag}>
                          {(dragProvided, dragSnapshot) => (
                            <div
                              ref={dragProvided.innerRef}
                              {...dragProvided.draggableProps}
                              {...dragProvided.dragHandleProps}
                              className={`rounded-xl border bg-white p-3.5 shadow-xs transition ${
                                dragSnapshot.isDragging ? 'border-indigo-400 shadow-lg' : 'border-slate-200/80 hover:border-slate-300'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <Link
                                  to={`/candidates/${c._id}`}
                                  className="text-sm font-semibold text-slate-900 hover:text-indigo-600 leading-snug"
                                >
                                  {c.name}
                                </Link>
                                {c.avgScore != null && (
                                  <span className="inline-flex items-center gap-0.5 rounded bg-amber-50 px-1.5 py-0.5 text-[11px] font-semibold text-amber-700 shrink-0">
                                    <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                                    {c.avgScore}
                                  </span>
                                )}
                              </div>
                              <p className="mt-1 text-xs text-slate-600 truncate">{c.job?.title || 'Unassigned Job'}</p>
                              <p className="mt-1 text-[11px] text-slate-400">
                                {c.experience ?? 0} yrs exp · {formatDate(c.createdAt)}
                              </p>
                              {c.skills?.length > 0 && (
                                <div className="mt-2 flex flex-wrap gap-1">
                                  {c.skills.slice(0, 3).map((s) => (
                                    <span key={s} className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600">
                                      {s}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}
                        </Draggable>
                      ))}
                      {provided.placeholder}
                    </div>
                  </div>
                )}
              </Droppable>
            ))}
          </div>
        </DragDropContext>
      )}

      <Modal
        open={Boolean(pendingReject)}
        onClose={() => {
          setPendingReject(null);
          setRejectTouched(false);
        }}
        title="Rejection Reason Required"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleConfirmReject} noValidate className="space-y-4">
          <div>
            <label className="label-text">Why is this candidate being rejected? *</label>
            <textarea
              rows={3}
              value={rejectionReason}
              onChange={(e) => setRejectionReason(e.target.value)}
              onBlur={() => setRejectTouched(true)}
              className={getFieldClass({ error: rejectErr, touched: rejectTouched })}
              placeholder="Enter rejection reason (at least 3 characters)..."
              required
            />
            <FieldFeedback error={rejectErr} touched={rejectTouched} />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setPendingReject(null)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={savingReject || Boolean(rejectErr)} className="btn-danger">
              {savingReject ? 'Saving...' : 'Reject Candidate'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
