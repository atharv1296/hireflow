import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  CalendarCheck,
  GitCompare,
  Globe,
  Layers,
  ShieldCheck,
} from 'lucide-react';
import { COMPANY } from '../../config/company';
import SectionHeading from '../common/SectionHeading';

const ICONS = {
  Layers,
  Globe,
  CalendarCheck,
  GitCompare,
  BarChart3,
  ShieldCheck,
};

export default function ServicesSection({ showDetails = false }) {
  return (
    <section className="py-16 sm:py-20 bg-slate-50 border-y border-slate-200/80">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-12">
        <SectionHeading
          eyebrow="Capabilities & Services"
          title="End-to-End Platform Solutions for Talent Teams"
          subtitle="Every HireFlow capability is engineered around real recruitment operations, transparent data models, and strict role-based security."
        />

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {COMPANY.services.map((service) => {
            const Icon = ICONS[service.icon] || Layers;
            return (
              <div
                key={service.id}
                id={service.id}
                className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs transition hover:border-blue-200 hover:shadow-md flex flex-col justify-between"
              >
                <div>
                  <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="text-base font-bold text-[#0A192F]">{service.title}</h3>
                  <p className="mt-2 text-sm text-slate-600 leading-relaxed">{service.shortDescription}</p>
                  {showDetails && (
                    <p className="mt-3 border-t border-slate-100 pt-3 text-xs text-slate-500 leading-relaxed">
                      {service.details}
                    </p>
                  )}
                </div>

                {!showDetails && (
                  <div className="mt-5 pt-3 border-t border-slate-100">
                    <Link
                      to={`/services#${service.id}`}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:text-blue-700"
                    >
                      Learn More
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
