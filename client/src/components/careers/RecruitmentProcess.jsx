import { COMPANY } from '../../config/company';
import SectionHeading from '../common/SectionHeading';

export default function RecruitmentProcess() {
  return (
    <section className="border-t border-slate-200/80 bg-slate-50 py-14 sm:py-16">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <SectionHeading
          eyebrow="How We Hire"
          title="A Clear, Respectful Hiring Process"
          subtitle="Every application moves through structured stages tracked transparently in HireFlow."
        />

        <div className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {COMPANY.recruitmentProcess.map((item) => (
            <div
              key={item.step}
              className="relative rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
            >
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#0A192F] text-xs font-bold text-white">
                {item.step}
              </span>
              <h3 className="mt-4 text-sm font-bold text-[#0A192F]">{item.title}</h3>
              <p className="mt-2 text-xs leading-relaxed text-slate-600">{item.description}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
