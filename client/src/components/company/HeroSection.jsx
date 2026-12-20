import { ArrowRight, Briefcase, CheckCircle2, Layers, ShieldCheck, Users } from 'lucide-react';
import { COMPANY } from '../../config/company';
import Button from '../common/Button';

export default function HeroSection() {
  return (
    <section className="relative overflow-hidden bg-gradient-to-br from-[#061224] via-[#0A192F] to-[#112A4C] text-white">
      <div
        className="pointer-events-none absolute inset-0 opacity-15"
        style={{
          backgroundImage:
            'radial-gradient(circle at 1px 1px, rgba(148, 163, 184, 0.45) 1px, transparent 0)',
          backgroundSize: '28px 28px',
        }}
      />

      <div className="relative mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
          <div className="lg:col-span-7 space-y-6 animate-fade-up">
            <span className="inline-flex items-center gap-2 rounded-full border border-blue-400/30 bg-blue-500/15 px-3.5 py-1 text-xs font-semibold text-blue-200">
              <ShieldCheck className="h-3.5 w-3.5 text-blue-300" />
              Enterprise Recruitment & Workforce Platform
            </span>

            <h1 className="text-3xl font-bold tracking-tight text-white sm:text-5xl leading-[1.15]">
              Connected Hiring Technology Built for Clarity and Scale
            </h1>

            <p className="max-w-2xl text-base text-slate-300 leading-relaxed sm:text-lg">
              {COMPANY.shortDescription}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Button to="/services" variant="primary" size="lg">
                Explore Our Services
                <ArrowRight className="h-4 w-4" />
              </Button>
              <Button to="/careers" variant="outlineWhite" size="lg">
                <Briefcase className="h-4 w-4" />
                Explore Careers
              </Button>
            </div>
          </div>

          <div className="lg:col-span-5 animate-fade-up">
            <div className="rounded-2xl border border-white/15 bg-white/5 p-6 backdrop-blur-md shadow-2xl space-y-4">
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <span className="text-xs font-semibold uppercase tracking-wider text-blue-200">
                  Unified Platform Architecture
                </span>
                <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">
                  Live MongoDB Connected
                </span>
              </div>

              <div className="space-y-3">
                {[
                  {
                    icon: Layers,
                    title: 'Company Website',
                    desc: 'Brand presence, service capabilities, and verified inquiry intake.',
                  },
                  {
                    icon: Users,
                    title: 'Public Careers Portal',
                    desc: 'Live open positions, PDF resume autofill, and duplicate-safe applications.',
                  },
                  {
                    icon: CheckCircle2,
                    title: 'Role-Based Internal ATS',
                    desc: 'Kanban pipeline, conflict-free interviews, scorecards, offers, and audit logs.',
                  },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <div
                      key={item.title}
                      className="flex items-start gap-3 rounded-xl border border-white/10 bg-[#0A192F]/70 p-3.5"
                    >
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-600/25 text-blue-300">
                        <Icon className="h-4 w-4" />
                      </div>
                      <div>
                        <h3 className="text-sm font-semibold text-white">{item.title}</h3>
                        <p className="mt-0.5 text-xs text-slate-300 leading-relaxed">{item.desc}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Non-numeric verified architectural highlights */}
        <div className="mt-14 grid grid-cols-1 gap-4 border-t border-white/10 pt-8 sm:grid-cols-2 lg:grid-cols-4">
          {COMPANY.highlights.map((item) => (
            <div key={item.label} className="rounded-xl border border-white/10 bg-white/5 p-4">
              <p className="text-[11px] font-medium uppercase tracking-wider text-blue-300">{item.label}</p>
              <p className="mt-1 text-base font-bold text-white">{item.value}</p>
              <p className="mt-1 text-xs text-slate-300 leading-snug">{item.detail}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
