import { useEffect, useState } from 'react';
import { Briefcase, Calendar, CheckCircle2, FileBadge2, Lock, MapPin, ShieldAlert } from 'lucide-react';
import { useParams, useSearchParams } from 'react-router-dom';
import { getPublicOfferDocument } from '../../api/applications';
import { getErrorMessage } from '../../api/axios';
import { JOB_TYPE_LABELS, formatCurrency, formatDate } from '../../utils/formatters';
import PageMeta from '../../components/common/PageMeta';
import Button from '../../components/common/Button';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import Badge from '../../components/ui/Badge';

export default function OfferLetterPage() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';

  const [offer, setOffer] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!token) {
      setError('A valid offer authorization token is required to view this document.');
      setLoading(false);
      return;
    }

    let active = true;
    getPublicOfferDocument(id, token)
      .then(({ data }) => {
        if (active) setOffer(data.offer);
      })
      .catch((err) => {
        if (active) setError(getErrorMessage(err, 'Unable to access offer document.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id, token]);

  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 sm:py-16">
      <PageMeta
        title={offer ? `Offer · ${offer.jobTitle}` : 'Offer Document'}
        description="Confidential employment offer document issued via HireFlow."
      />

      {loading ? (
        <LoadingSpinner label="Verifying offer document access..." />
      ) : error || !offer ? (
        <div className="rounded-3xl border border-rose-200 bg-white p-8 text-center shadow-sm space-y-4">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
            <ShieldAlert className="h-7 w-7" />
          </div>
          <h1 className="text-xl font-bold text-[#0A192F]">Offer Document Unavailable</h1>
          <p className="mx-auto max-w-md text-sm text-slate-600">{error}</p>
          <Button to="/careers" variant="secondary" size="sm">
            Return to Careers Portal
          </Button>
        </div>
      ) : (
        <div className="rounded-3xl border border-slate-200 bg-white shadow-sm overflow-hidden">
          <div className="bg-gradient-to-r from-[#0A192F] to-[#112A4C] px-8 py-7 text-white flex flex-wrap items-start justify-between gap-4">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-400/30 bg-blue-500/20 px-3 py-1 text-[11px] font-semibold text-blue-200">
                <Lock className="h-3 w-3" />
                Confidential Employment Offer
              </span>
              <h1 className="mt-3 text-2xl font-bold">{offer.jobTitle}</h1>
              <p className="mt-1 text-sm text-slate-300">
                Issued to {offer.candidateName} ({offer.candidateEmail})
              </p>
            </div>
            <Badge value={offer.status} />
          </div>

          <div className="p-8 space-y-6">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 rounded-2xl border border-slate-200 bg-slate-50 p-5 text-sm">
              <div>
                <p className="text-xs text-slate-500">Department</p>
                <p className="mt-0.5 font-semibold text-slate-900">{offer.department}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Annual Compensation</p>
                <p className="mt-0.5 text-lg font-bold text-[#0A192F]">{formatCurrency(offer.salary)}</p>
              </div>
              <div className="flex items-start gap-2">
                <MapPin className="mt-0.5 h-4 w-4 text-slate-400 shrink-0" />
                <div>
                  <p className="text-xs text-slate-500">Work Location</p>
                  <p className="font-semibold text-slate-900">{offer.location}</p>
                </div>
              </div>
              <div className="flex items-start gap-2">
                <Briefcase className="mt-0.5 h-4 w-4 text-slate-400 shrink-0" />
                <div>
                  <p className="text-xs text-slate-500">Employment Type</p>
                  <p className="font-semibold text-slate-900">
                    {JOB_TYPE_LABELS[offer.employmentType] || offer.employmentType}
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-2">
                <Calendar className="mt-0.5 h-4 w-4 text-slate-400 shrink-0" />
                <div>
                  <p className="text-xs text-slate-500">Joining Date</p>
                  <p className="font-semibold text-slate-900">{formatDate(offer.joiningDate)}</p>
                </div>
              </div>
              <div className="flex items-start gap-2">
                <FileBadge2 className="mt-0.5 h-4 w-4 text-slate-400 shrink-0" />
                <div>
                  <p className="text-xs text-slate-500">Acceptance Deadline</p>
                  <p className="font-semibold text-slate-900">{formatDate(offer.expiryDate)}</p>
                </div>
              </div>
            </div>

            {offer.notes && (
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                  Offer Notes & Terms
                </h2>
                <p className="text-sm leading-relaxed text-slate-700 whitespace-pre-line">{offer.notes}</p>
              </div>
            )}

            <div className="flex items-start gap-2.5 rounded-xl border border-blue-100 bg-blue-50/70 p-4 text-xs text-slate-700 leading-relaxed">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
              <span>
                To accept, ask questions, or request clarifications before{' '}
                <strong>{formatDate(offer.expiryDate)}</strong>, please reply directly to your HR coordinator
                via email so they can record your formal response in HireFlow.
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
