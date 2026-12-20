import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FileBadge2, Plus, Search } from 'lucide-react';
import api, { getErrorMessage } from '../api/axios';
import { useToast } from '../context/ToastContext';
import { OFFER_STATUSES, formatCurrency, formatDate } from '../utils/formatters';
import Badge from '../components/ui/Badge';
import EmptyState from '../components/ui/EmptyState';
import { FieldFeedback, getFieldClass } from '../components/ui/FormField';
import Modal from '../components/ui/Modal';
import Pagination from '../components/ui/Pagination';
import { TableSkeleton } from '../components/ui/Skeleton';
import {
  extractApiFieldErrors,
  getLocalTodayIso,
  validateDateNotPast,
  validateNonNegativeNumber,
  validateOptionalText,
} from '../utils/validators';

export default function OffersListPage() {
  const toast = useToast();

  const [offers, setOffers] = useState([]);
  const [offerStageCandidates, setOfferStageCandidates] = useState([]);
  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({ candidate: '', salary: '', joiningDate: '', expiryDate: '', notes: '' });
  const [touched, setTouched] = useState({});
  const [serverErrors, setServerErrors] = useState({});
  const [creating, setCreating] = useState(false);

  const fetchOffers = async () => {
    setLoading(true);
    try {
      const params = { page, limit: 15 };
      if (q.trim()) params.q = q.trim();
      if (statusFilter) params.status = statusFilter;
      const { data } = await api.get('/offers', { params });
      setOffers(data.offers || []);
      setPages(data.pages || 1);
      setTotal(data.total || 0);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to load offers'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOffers();
  }, [page, q, statusFilter]);

  const openCreateModal = async () => {
    setTouched({});
    setServerErrors({});
    setCreateOpen(true);
    try {
      const { data } = await api.get('/candidates', { params: { stage: 'Offer', limit: 100 } });
      setOfferStageCandidates(data.candidates || []);
    } catch {
      setOfferStageCandidates([]);
    }
  };

  const expiryErr =
    validateDateNotPast(form.expiryDate, { label: 'Offer expiry date', required: true }) ||
    (form.expiryDate && form.joiningDate && form.expiryDate > form.joiningDate
      ? 'Offer expiry date cannot be after joining date.'
      : '');
  const clientErrors = {
    candidate: !form.candidate ? 'Please select a candidate in Offer stage.' : '',
    salary: validateNonNegativeNumber(form.salary, { label: 'Offered salary', required: true }),
    joiningDate: validateDateNotPast(form.joiningDate, { label: 'Joining date', required: true }),
    expiryDate: expiryErr,
    notes: validateOptionalText(form.notes, { label: 'Offer notes', max: 2000 }),
  };
  const errors = Object.keys(clientErrors).reduce(
    (acc, key) => ({ ...acc, [key]: clientErrors[key] || serverErrors[key] || '' }),
    {}
  );
  const canCreate = Object.values(clientErrors).every((e) => !e);

  const handleCreateOffer = async (e) => {
    e.preventDefault();
    setTouched({ candidate: true, salary: true, joiningDate: true, expiryDate: true, notes: true });
    if (!canCreate) {
      toast.error('Please review the highlighted offer fields.');
      return;
    }

    const selected = offerStageCandidates.find((c) => c._id === form.candidate);
    setCreating(true);
    try {
      await api.post('/offers', {
        candidate: form.candidate,
        job: selected?.job?._id,
        salary: Number(form.salary),
        joiningDate: form.joiningDate,
        expiryDate: form.expiryDate,
        notes: form.notes.trim(),
      });
      toast.success('Offer created successfully');
      setCreateOpen(false);
      setForm({ candidate: '', salary: '', joiningDate: '', expiryDate: '', notes: '' });
      setTouched({});
      setServerErrors({});
      fetchOffers();
    } catch (err) {
      const apiFields = extractApiFieldErrors(err);
      if (Object.keys(apiFields).length > 0) setServerErrors(apiFields);
      toast.error(getErrorMessage(err, 'Failed to create offer'));
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-slate-500">Create, track, and finalize candidate job offers</p>
        <button type="button" onClick={openCreateModal} className="btn-primary">
          <Plus className="h-4 w-4" />
          Create Offer
        </button>
      </div>

      <div className="card p-4 grid grid-cols-1 gap-3 sm:grid-cols-2 max-w-2xl">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={q}
            onChange={(e) => {
              setPage(1);
              setQ(e.target.value);
            }}
            placeholder="Search candidate name or email..."
            className="input-field pl-9"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => {
            setPage(1);
            setStatusFilter(e.target.value);
          }}
          className="input-field"
        >
          <option value="">All Statuses</option>
          {OFFER_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <TableSkeleton rows={5} cols={6} />
      ) : offers.length === 0 ? (
        <EmptyState
          icon={FileBadge2}
          title="No offers found"
          description="Move a candidate with interview feedback to the Offer stage to create an offer."
          action={
            <button type="button" onClick={openCreateModal} className="btn-primary">
              <Plus className="h-4 w-4" />
              Create Offer
            </button>
          }
        />
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <tr>
                  <th className="px-5 py-3">Candidate</th>
                  <th className="px-4 py-3">Job Role</th>
                  <th className="px-4 py-3">Offered Salary</th>
                  <th className="px-4 py-3">Joining Date</th>
                  <th className="px-4 py-3">Expiry Date</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {offers.map((offer) => (
                  <tr key={offer._id} className="hover:bg-slate-50/60">
                    <td className="px-5 py-3.5">
                      <Link to={`/candidates/${offer.candidate?._id}`} className="font-semibold text-slate-900 hover:text-indigo-600">
                        {offer.candidate?.name}
                      </Link>
                      <p className="text-xs text-slate-500">{offer.candidate?.email}</p>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-700">{offer.job?.title}</td>
                    <td className="px-4 py-3.5 text-xs font-semibold text-slate-900 tabular-nums">
                      {formatCurrency(offer.salary)}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600">{formatDate(offer.joiningDate)}</td>
                    <td className="px-4 py-3.5 text-xs text-slate-600">{formatDate(offer.expiryDate)}</td>
                    <td className="px-4 py-3.5">
                      <Badge value={offer.status} />
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <Link to={`/offers/${offer._id}`} className="btn-secondary px-3 py-1 text-xs">
                        Manage
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={page} pages={pages} total={total} onPageChange={setPage} />
        </div>
      )}

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create Job Offer" maxWidth="max-w-md">
        <form onSubmit={handleCreateOffer} noValidate className="space-y-4">
          <div>
            <label className="label-text">Candidate (Offer Stage) *</label>
            <select
              value={form.candidate}
              onChange={(e) => {
                setForm((f) => ({ ...f, candidate: e.target.value }));
                setServerErrors((s) => ({ ...s, candidate: '' }));
              }}
              onBlur={() => setTouched((t) => ({ ...t, candidate: true }))}
              className={getFieldClass({ error: errors.candidate, touched: touched.candidate })}
              required
            >
              <option value="">Select Candidate</option>
              {offerStageCandidates.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.name} — {c.job?.title}
                </option>
              ))}
            </select>
            <FieldFeedback error={errors.candidate} touched={touched.candidate} />
            {offerStageCandidates.length === 0 && (
              <p className="mt-1 text-[11px] text-amber-700">
                No candidates currently in the Offer stage.
              </p>
            )}
          </div>
          <div>
            <label className="label-text">Offered Annual Salary *</label>
            <input
              type="number"
              min={0}
              value={form.salary}
              onChange={(e) => {
                setForm((f) => ({ ...f, salary: e.target.value }));
                setServerErrors((s) => ({ ...s, salary: '' }));
              }}
              onBlur={() => setTouched((t) => ({ ...t, salary: true }))}
              placeholder="e.g. 1600000"
              className={getFieldClass({ error: errors.salary, touched: touched.salary })}
              required
            />
            <FieldFeedback error={errors.salary} touched={touched.salary} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label-text">Joining Date *</label>
              <input
                type="date"
                min={getLocalTodayIso()}
                value={form.joiningDate}
                onChange={(e) => {
                  setForm((f) => ({ ...f, joiningDate: e.target.value }));
                  setServerErrors((s) => ({ ...s, joiningDate: '' }));
                }}
                onBlur={() => setTouched((t) => ({ ...t, joiningDate: true }))}
                className={getFieldClass({ error: errors.joiningDate, touched: touched.joiningDate })}
                required
              />
              <FieldFeedback error={errors.joiningDate} touched={touched.joiningDate} />
            </div>
            <div>
              <label className="label-text">Expiry Date *</label>
              <input
                type="date"
                min={getLocalTodayIso()}
                max={form.joiningDate || undefined}
                value={form.expiryDate}
                onChange={(e) => {
                  setForm((f) => ({ ...f, expiryDate: e.target.value }));
                  setServerErrors((s) => ({ ...s, expiryDate: '' }));
                }}
                onBlur={() => setTouched((t) => ({ ...t, expiryDate: true }))}
                className={getFieldClass({ error: errors.expiryDate, touched: touched.expiryDate })}
                required
              />
              <FieldFeedback error={errors.expiryDate} touched={touched.expiryDate} />
            </div>
          </div>
          <div>
            <label className="label-text">Offer Notes</label>
            <textarea
              rows={2}
              value={form.notes}
              onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
              onBlur={() => setTouched((t) => ({ ...t, notes: true }))}
              className={getFieldClass({ error: errors.notes, touched: touched.notes })}
            />
            <FieldFeedback error={errors.notes} touched={touched.notes} />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCreateOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={creating || !canCreate} className="btn-primary">
              {creating ? 'Creating...' : 'Create Offer'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
