import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Edit3, XCircle } from 'lucide-react';
import api, { getErrorMessage } from '../api/axios';
import { useToast } from '../context/ToastContext';
import { formatCurrency, formatDate, toDateInputValue } from '../utils/formatters';
import Badge from '../components/ui/Badge';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import { FieldFeedback, getFieldClass } from '../components/ui/FormField';
import Modal from '../components/ui/Modal';
import {
  extractApiFieldErrors,
  getLocalTodayIso,
  validateDateNotPast,
  validateNonNegativeNumber,
  validateOptionalText,
} from '../utils/validators';

export default function OfferDetailsPage() {
  const { id } = useParams();
  const toast = useToast();

  const [offer, setOffer] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [editOpen, setEditOpen] = useState(false);
  const [editForm, setEditForm] = useState({ salary: '', joiningDate: '', expiryDate: '', notes: '' });
  const [editTouched, setEditTouched] = useState({});
  const [editServerErrors, setEditServerErrors] = useState({});
  const [savingEdit, setSavingEdit] = useState(false);

  const [confirmStatus, setConfirmStatus] = useState(null);
  const [acting, setActing] = useState(false);

  const loadOffer = async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get(`/offers/${id}`);
      const o = data.offer;
      setOffer(o);
      setEditForm({
        salary: o.salary ?? '',
        joiningDate: toDateInputValue(o.joiningDate),
        expiryDate: toDateInputValue(o.expiryDate),
        notes: o.notes || '',
      });
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load offer'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOffer();
  }, [id]);

  const editExpiryErr =
    validateDateNotPast(editForm.expiryDate, { label: 'Offer expiry date', required: true }) ||
    (editForm.expiryDate && editForm.joiningDate && editForm.expiryDate > editForm.joiningDate
      ? 'Offer expiry date cannot be after joining date.'
      : '');
  const editClientErrors = {
    salary: validateNonNegativeNumber(editForm.salary, { label: 'Offered salary', required: true }),
    joiningDate: validateDateNotPast(editForm.joiningDate, { label: 'Joining date', required: true }),
    expiryDate: editExpiryErr,
    notes: validateOptionalText(editForm.notes, { label: 'Notes', max: 2000 }),
  };
  const editErrors = Object.keys(editClientErrors).reduce(
    (acc, key) => ({ ...acc, [key]: editClientErrors[key] || editServerErrors[key] || '' }),
    {}
  );
  const canSaveEdit = Object.values(editClientErrors).every((e) => !e);

  const handleEdit = async (e) => {
    e.preventDefault();
    setEditTouched({ salary: true, joiningDate: true, expiryDate: true, notes: true });
    if (!canSaveEdit) {
      toast.error('Please review the highlighted offer fields.');
      return;
    }
    setSavingEdit(true);
    try {
      await api.put(`/offers/${id}`, {
        salary: Number(editForm.salary),
        joiningDate: editForm.joiningDate,
        expiryDate: editForm.expiryDate,
        notes: editForm.notes.trim(),
      });
      toast.success('Offer updated');
      setEditOpen(false);
      setEditTouched({});
      setEditServerErrors({});
      loadOffer();
    } catch (err) {
      const apiFields = extractApiFieldErrors(err);
      if (Object.keys(apiFields).length > 0) setEditServerErrors(apiFields);
      toast.error(getErrorMessage(err, 'Failed to update offer'));
    } finally {
      setSavingEdit(false);
    }
  };

  const handleStatusConfirm = async () => {
    if (!confirmStatus) return;
    setActing(true);
    try {
      await api.patch(`/offers/${id}/status`, { status: confirmStatus });
      toast.success(`Offer marked as ${confirmStatus}`);
      setConfirmStatus(null);
      loadOffer();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to update offer status'));
      setConfirmStatus(null);
    } finally {
      setActing(false);
    }
  };

  if (loading) return <div className="card p-8 text-sm text-slate-500">Loading offer details...</div>;
  if (error) return <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{error}</div>;
  if (!offer) return null;

  return (
    <div className="max-w-3xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to="/offers" className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900">
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Offers
        </Link>

        {offer.status === 'Pending' && (
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => setEditOpen(true)} className="btn-secondary">
              <Edit3 className="h-4 w-4" />
              Edit Offer
            </button>
            <button type="button" onClick={() => setConfirmStatus('Accepted')} className="btn-primary">
              <CheckCircle2 className="h-4 w-4" />
              Mark Accepted
            </button>
            <button type="button" onClick={() => setConfirmStatus('Declined')} className="btn-danger">
              <XCircle className="h-4 w-4" />
              Declined
            </button>
            <button type="button" onClick={() => setConfirmStatus('Withdrawn')} className="btn-secondary">
              Withdraw
            </button>
          </div>
        )}
      </div>

      <div className="card p-6 space-y-5">
        <div className="flex items-start justify-between border-b border-slate-100 pb-4">
          <div>
            <div className="flex items-center gap-2.5">
              <h2 className="text-xl font-semibold text-slate-900">{offer.candidate?.name}</h2>
              <Badge value={offer.status} />
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Offer for{' '}
              <Link to={`/jobs/${offer.job?._id}`} className="font-semibold text-indigo-600 hover:underline">
                {offer.job?.title}
              </Link>{' '}
              ({offer.job?.department})
            </p>
          </div>
          <Link to={`/candidates/${offer.candidate?._id}`} className="btn-secondary px-3 py-1.5 text-xs">
            View Candidate
          </Link>
        </div>

        <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 text-sm">
          <div>
            <dt className="text-xs text-slate-500">Offered Compensation</dt>
            <dd className="mt-0.5 text-lg font-semibold text-slate-900 tabular-nums">{formatCurrency(offer.salary)}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Job Openings Progress</dt>
            <dd className="mt-0.5 font-medium text-slate-900 tabular-nums">
              {offer.job?.filled} / {offer.job?.openings} filled ({offer.job?.status})
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Joining Date</dt>
            <dd className="mt-0.5 font-medium text-slate-900">{formatDate(offer.joiningDate)}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Offer Expiry Date</dt>
            <dd className="mt-0.5 font-medium text-slate-900">{formatDate(offer.expiryDate)}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Created By</dt>
            <dd className="mt-0.5 font-medium text-slate-900">{offer.createdBy?.name || '—'}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Created On</dt>
            <dd className="mt-0.5 font-medium text-slate-900">{formatDate(offer.createdAt)}</dd>
          </div>
        </dl>

        {offer.notes && (
          <div className="rounded-lg border border-slate-100 bg-slate-50 p-3.5">
            <p className="text-xs font-semibold text-slate-700 mb-1">Offer Notes</p>
            <p className="text-xs text-slate-600 whitespace-pre-line">{offer.notes}</p>
          </div>
        )}
      </div>

      <Modal
        open={editOpen}
        onClose={() => {
          setEditOpen(false);
          setEditTouched({});
          setEditServerErrors({});
        }}
        title="Edit Pending Offer"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleEdit} noValidate className="space-y-4">
          <div>
            <label className="label-text">Offered Salary *</label>
            <input
              type="number"
              min={0}
              value={editForm.salary}
              onChange={(e) => {
                setEditForm((f) => ({ ...f, salary: e.target.value }));
                setEditServerErrors((s) => ({ ...s, salary: '' }));
              }}
              onBlur={() => setEditTouched((t) => ({ ...t, salary: true }))}
              className={getFieldClass({ error: editErrors.salary, touched: editTouched.salary })}
              required
            />
            <FieldFeedback error={editErrors.salary} touched={editTouched.salary} />
          </div>
          <div>
            <label className="label-text">Joining Date *</label>
            <input
              type="date"
              min={getLocalTodayIso()}
              value={editForm.joiningDate}
              onChange={(e) => {
                setEditForm((f) => ({ ...f, joiningDate: e.target.value }));
                setEditServerErrors((s) => ({ ...s, joiningDate: '' }));
              }}
              onBlur={() => setEditTouched((t) => ({ ...t, joiningDate: true }))}
              className={getFieldClass({ error: editErrors.joiningDate, touched: editTouched.joiningDate })}
              required
            />
            <FieldFeedback error={editErrors.joiningDate} touched={editTouched.joiningDate} />
          </div>
          <div>
            <label className="label-text">Expiry Date *</label>
            <input
              type="date"
              min={getLocalTodayIso()}
              max={editForm.joiningDate || undefined}
              value={editForm.expiryDate}
              onChange={(e) => {
                setEditForm((f) => ({ ...f, expiryDate: e.target.value }));
                setEditServerErrors((s) => ({ ...s, expiryDate: '' }));
              }}
              onBlur={() => setEditTouched((t) => ({ ...t, expiryDate: true }))}
              className={getFieldClass({ error: editErrors.expiryDate, touched: editTouched.expiryDate })}
              required
            />
            <FieldFeedback error={editErrors.expiryDate} touched={editTouched.expiryDate} />
          </div>
          <div>
            <label className="label-text">Notes</label>
            <textarea
              rows={2}
              value={editForm.notes}
              onChange={(e) => setEditForm((f) => ({ ...f, notes: e.target.value }))}
              onBlur={() => setEditTouched((t) => ({ ...t, notes: true }))}
              className={getFieldClass({ error: editErrors.notes, touched: editTouched.notes })}
            />
            <FieldFeedback error={editErrors.notes} touched={editTouched.notes} />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={savingEdit || !canSaveEdit} className="btn-primary">
              {savingEdit ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(confirmStatus)}
        onClose={() => setConfirmStatus(null)}
        onConfirm={handleStatusConfirm}
        title={`Mark Offer as ${confirmStatus}`}
        message={
          confirmStatus === 'Accepted'
            ? 'Accepting this offer will move the candidate to Hired, increment filled positions on the job, and automatically close the job if all openings are filled.'
            : `Are you sure you want to mark this offer as ${confirmStatus}? This action cannot be undone.`
        }
        confirmLabel={`Confirm ${confirmStatus}`}
        danger={confirmStatus === 'Declined' || confirmStatus === 'Withdrawn'}
        loading={acting}
      />
    </div>
  );
}
