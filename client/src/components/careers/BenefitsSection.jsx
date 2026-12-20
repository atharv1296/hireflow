import { CheckCircle2 } from 'lucide-react';
import { COMPANY } from '../../config/company';
import SectionHeading from '../common/SectionHeading';

export default function BenefitsSection({ departments = [], selectedDepartment = '', onSelectDepartment }) {
  return (
    <section className="border-t border-slate-200/80 bg-white py-14 sm:py-16">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-12">
        <div>
          <SectionHeading
            eyebrow="Why Join HireFlow"
            title="Culture, Ownership, and Engineering Growth"
            subtitle="We value structured execution, direct collaboration, and software quality over unnecessary hierarchy."
          />

          <div className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {COMPANY.benefits.map((benefit) => (
              <div
                key={benefit.title}
                className="rounded-2xl border border-slate-200 bg-slate-50/70 p-5 transition hover:border-blue-200 hover:bg-white"
              >
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                  <CheckCircle2 className="h-4 w-4" />
                </div>
                <h3 className="mt-3.5 text-sm font-bold text-[#0A192F]">{benefit.title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{benefit.description}</p>
              </div>
            ))}
          </div>
        </div>

        {departments.length > 0 && (
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-6 sm:p-7">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="text-base font-bold text-[#0A192F]">Hiring Departments</h3>
                <p className="mt-1 text-xs text-slate-600">
                  Filter open requisitions quickly by selecting an active department.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => onSelectDepartment?.('')}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                    selectedDepartment === ''
                      ? 'bg-[#0A192F] text-white'
                      : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  All Teams
                </button>
                {departments.map((dept) => (
                  <button
                    key={dept}
                    type="button"
                    onClick={() => onSelectDepartment?.(dept)}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                      selectedDepartment === dept
                        ? 'bg-blue-600 text-white'
                        : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {dept}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
