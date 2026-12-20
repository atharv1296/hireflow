import { COMPANY } from '../../config/company';
import PageMeta from '../../components/common/PageMeta';

export default function LegalPage({ type = 'privacy' }) {
  const isPrivacy = type === 'privacy';
  const title = isPrivacy ? 'Privacy Policy' : 'Terms and Conditions';

  return (
    <>
      <PageMeta title={title} description={`${COMPANY.name} ${title}`} />
      <section className="bg-[#0A192F] py-12 text-white">
        <div className="mx-auto max-w-4xl px-4 sm:px-6">
          <h1 className="text-2xl font-bold sm:text-3xl">{title}</h1>
          <p className="mt-2 text-xs text-slate-300">{COMPANY.legalName} · Effective 2026</p>
        </div>
      </section>

      <section className="mx-auto max-w-4xl px-4 py-12 sm:px-6 space-y-6 text-sm text-slate-700 leading-relaxed">
        {isPrivacy ? (
          <>
            <p>
              {COMPANY.name} respects candidate and employee privacy. Information submitted through our Careers Portal
              or Contact Form (including contact details, resumes, cover notes, and compensation expectations) is stored
              solely for recruitment evaluation and enquiry response.
            </p>
            <p>
              Access to candidate records, resumes, interview scorecards, and compensation details is restricted on the
              backend through authenticated Role-Based Access Control (RBAC). Resumes are never exposed through public
              directories.
            </p>
          </>
        ) : (
          <>
            <p>
              By accessing {COMPANY.name}&apos;s public website, Careers Portal, or Employee Portal, you agree to submit
              accurate information and respect system access boundaries.
            </p>
            <p>
              Internal Employee Portal access is restricted exclusively to authorized personnel provisioned by Admin or
              HR administrators. Unauthorized access attempts or misuse of recruitment records are strictly prohibited.
            </p>
          </>
        )}
      </section>
    </>
  );
}
