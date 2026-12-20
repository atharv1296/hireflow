import { Compass, Eye, History, Shield } from 'lucide-react';
import { COMPANY } from '../../config/company';
import SectionHeading from '../common/SectionHeading';

export default function AboutSection({ compact = false }) {
  return (
    <section className="py-16 sm:py-20 bg-white">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-12">
        <SectionHeading
          eyebrow="About HireFlow"
          title="Purpose-Built Technology for Structured Hiring"
          subtitle={COMPANY.shortDescription}
        />

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-7 space-y-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-white">
              <Compass className="h-5 w-5" />
            </div>
            <h3 className="text-lg font-bold text-[#0A192F]">Our Mission</h3>
            <p className="text-sm text-slate-600 leading-relaxed">{COMPANY.mission}</p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-7 space-y-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0A192F] text-white">
              <Eye className="h-5 w-5" />
            </div>
            <h3 className="text-lg font-bold text-[#0A192F]">Our Vision</h3>
            <p className="text-sm text-slate-600 leading-relaxed">{COMPANY.vision}</p>
          </div>
        </div>

        {!compact && (
          <div className="rounded-2xl border border-slate-200 bg-[#0A192F] text-white p-7 sm:p-10 grid grid-cols-1 gap-6 lg:grid-cols-12 items-center">
            <div className="lg:col-span-4 space-y-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-blue-300">
                <History className="h-4 w-4" />
                Our Story
              </span>
              <h3 className="text-2xl font-bold">Why We Built HireFlow</h3>
            </div>
            <p className="lg:col-span-8 text-sm sm:text-base text-slate-300 leading-relaxed">{COMPANY.history}</p>
          </div>
        )}

        <div>
          <h3 className="text-center text-sm font-semibold uppercase tracking-wider text-slate-500 mb-6">
            Core Values
          </h3>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {COMPANY.values.map((val) => (
              <div key={val.title} className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="mb-3 flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                  <Shield className="h-4 w-4" />
                </div>
                <h4 className="text-sm font-bold text-slate-900">{val.title}</h4>
                <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">{val.description}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
