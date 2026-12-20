import { useState } from 'react';
import { CheckCircle2, Clock, Mail, MapPin, Phone, Send } from 'lucide-react';
import { COMPANY } from '../../config/company';
import { submitContactInquiry } from '../../api/applications';
import { getErrorMessage } from '../../api/axios';
import { useToast } from '../../context/ToastContext';
import {
  collapseSpaces,
  extractApiFieldErrors,
  normalizeEmail,
  validateEmail,
  validatePersonName,
  validateRequiredText,
} from '../../utils/validators';
import SectionHeading from '../common/SectionHeading';
import { FieldFeedback, getFieldClass } from '../ui/FormField';

export default function ContactSection() {
  const toast = useToast();
  const [form, setForm] = useState({ name: '', email: '', subject: '', message: '' });
  const [touched, setTouched] = useState({});
  const [serverErrors, setServerErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const clientErrors = {
    name: validatePersonName(form.name, { label: 'Full name', min: 2, max: 100 }),
    email: validateEmail(form.email),
    subject: validateRequiredText(form.subject, { label: 'Subject', min: 3, max: 160 }),
    message: validateRequiredText(form.message, { label: 'Message', min: 10, max: 3000 }),
  };

  const errors = {
    name: clientErrors.name || serverErrors.name || '',
    email: clientErrors.email || serverErrors.email || '',
    subject: clientErrors.subject || serverErrors.subject || '',
    message: clientErrors.message || serverErrors.message || '',
  };

  const canSubmit = !clientErrors.name && !clientErrors.email && !clientErrors.subject && !clientErrors.message;

  const handleFieldChange = (field) => (e) => {
    const val = e.target.value;
    setForm((prev) => ({ ...prev, [field]: val }));
    setServerErrors((prev) => ({ ...prev, [field]: '' }));
    setError('');
  };

  const handleBlur = (field) => () => {
    setTouched((prev) => ({ ...prev, [field]: true }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setTouched({ name: true, email: true, subject: true, message: true });
    setError('');

    if (!canSubmit) {
      toast.error('Please fix the highlighted fields before sending your enquiry.');
      return;
    }

    setSubmitting(true);
    try {
      await submitContactInquiry({
        name: collapseSpaces(form.name),
        email: normalizeEmail(form.email),
        subject: collapseSpaces(form.subject),
        message: form.message.trim(),
      });
      setSubmitted(true);
      setForm({ name: '', email: '', subject: '', message: '' });
      setTouched({});
      setServerErrors({});
      toast.success('Enquiry submitted successfully');
    } catch (err) {
      const msg = getErrorMessage(err, 'Failed to submit enquiry. Please try again.');
      setError(msg);
      const apiFields = extractApiFieldErrors(err);
      if (Object.keys(apiFields).length > 0) setServerErrors(apiFields);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="py-16 sm:py-20 bg-slate-50">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-12">
        <SectionHeading
          eyebrow="Get in Touch"
          title="Contact HireFlow"
          subtitle="Reach out for platform questions, partnership enquiries, or recruitment support."
        />

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-5">
          {/* Configurable Contact Info */}
          <div className="lg:col-span-2 rounded-2xl bg-[#0A192F] p-7 text-white space-y-6">
            <div>
              <h3 className="text-lg font-bold">Contact Information</h3>
              <p className="mt-1 text-xs text-slate-300">
                Direct channels configured in <code className="text-blue-300">client/src/config/company.js</code>.
              </p>
            </div>

            <div className="space-y-4 text-sm">
              <div className="flex items-start gap-3">
                <Mail className="h-4.5 w-4.5 text-blue-400 shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs text-slate-400">General & Careers Email</p>
                  <p className="font-medium">{COMPANY.contact.supportEmail}</p>
                  <p className="text-xs text-slate-300">{COMPANY.contact.email}</p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <Phone className="h-4.5 w-4.5 text-blue-400 shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs text-slate-400">Phone</p>
                  <p className="font-medium">{COMPANY.contact.phone}</p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <MapPin className="h-4.5 w-4.5 text-blue-400 shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs text-slate-400">Office Location</p>
                  <p className="font-medium">{COMPANY.contact.address}</p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <Clock className="h-4.5 w-4.5 text-blue-400 shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs text-slate-400">Business Hours</p>
                  <p className="font-medium">{COMPANY.contact.hours}</p>
                </div>
              </div>
            </div>
          </div>

          {/* Contact Inquiry Form backed by POST /api/public/contact */}
          <div className="lg:col-span-3 rounded-2xl border border-slate-200 bg-white p-7 shadow-sm">
            <h3 className="text-lg font-bold text-[#0A192F]">Send Us an Enquiry</h3>
            <p className="mt-1 text-xs text-slate-500">
              All enquiries are stored securely in HireFlow and reviewed by HR and Admin staff.
            </p>

            {submitted && (
              <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-800">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <div>
                  <p className="font-semibold">Enquiry Received</p>
                  <p className="mt-0.5">Thank you for contacting HireFlow. Our team will review your message shortly.</p>
                </div>
              </div>
            )}

            {error && (
              <div role="alert" className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="contact-name" className="label-text">
                    Full Name *
                  </label>
                  <input
                    id="contact-name"
                    type="text"
                    value={form.name}
                    onChange={handleFieldChange('name')}
                    onBlur={handleBlur('name')}
                    className={getFieldClass({ error: errors.name, touched: touched.name })}
                    placeholder="Rohan Kulkarni"
                    required
                  />
                  <FieldFeedback
                    error={errors.name}
                    valid={!errors.name && Boolean(form.name.trim())}
                    touched={touched.name}
                    validText="Valid name"
                  />
                </div>

                <div>
                  <label htmlFor="contact-email" className="label-text">
                    Email Address *
                  </label>
                  <input
                    id="contact-email"
                    type="email"
                    value={form.email}
                    onChange={handleFieldChange('email')}
                    onBlur={handleBlur('email')}
                    className={getFieldClass({ error: errors.email, touched: touched.email })}
                    placeholder="rohan@company.com"
                    required
                  />
                  <FieldFeedback
                    error={errors.email}
                    valid={!errors.email && Boolean(form.email.trim())}
                    touched={touched.email}
                    validText="Valid email address"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="contact-subject" className="label-text">
                  Subject *
                </label>
                <input
                  id="contact-subject"
                  type="text"
                  value={form.subject}
                  onChange={handleFieldChange('subject')}
                  onBlur={handleBlur('subject')}
                  className={getFieldClass({ error: errors.subject, touched: touched.subject })}
                  placeholder="How can our team help?"
                  required
                />
                <FieldFeedback error={errors.subject} touched={touched.subject} />
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label htmlFor="contact-message" className="label-text">
                    Message *
                  </label>
                  <span className="text-[11px] text-slate-400">{form.message.trim().length}/3000 (min 10)</span>
                </div>
                <textarea
                  id="contact-message"
                  rows={4}
                  maxLength={3000}
                  value={form.message}
                  onChange={handleFieldChange('message')}
                  onBlur={handleBlur('message')}
                  className={getFieldClass({ error: errors.message, touched: touched.message })}
                  placeholder="Write your question or enquiry (at least 10 characters)..."
                  required
                />
                <FieldFeedback error={errors.message} touched={touched.message} />
              </div>

              <div className="flex justify-end pt-1">
                <button
                  type="submit"
                  disabled={submitting || !canSubmit}
                  className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Send className="h-4 w-4" />
                  {submitting ? 'Submitting...' : 'Send Enquiry'}
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </section>
  );
}
