import { ArrowDown, Briefcase, Building2, CheckCircle2, Sparkles } from 'lucide-react';
import { COMPANY } from '../../config/company';
import Button from '../common/Button';

export default function CareersHero({ openCount = 0, departments = [] }) {
  const scrollToOpenings = () => {
    const el = document.getElementById('open-positions');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <section className="relative overflow-hidden bg-gradient-to-br from-[#061224] via-[#0A192F] to-[#112A4C] text-white">
      <div
        className="pointer-events-none absolute inset-0 opacity-15"
        style={{
          backgroundImage:
            'radial-gradient(circle at 1px 1px, rgba(148, 163, 184, 0.45) 1px, transparent 0)',
          backgroundSize: '26px 26px',
        }}
      />

      <div className="relative mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
          <div className="lg:col-span-7 space-y-5 animate-fade-up">
            <span className="inline-flex items-center gap-2 rounded-full border border-blue-400/30 bg-blue-500/15 px-3.5 py-1 text-xs font-semibold text-blue-200">
              <Sparkles className="h-3.5 w-3.5 text-blue-300" />
              Careers at {COMPANY.name}
            </span>

            <h1 className="text-3xl font-bold tracking-tight text-white sm:text-5xl leading-[1.15]">
              Build Thoughtful Recruitment Software With Us
            </h1>

            <p className="max-w-2xl text-base text-slate-300 leading-relaxed">
              Join an engineering-driven team building transparent hiring tools, role-safe workflows, and
              modern enterprise web applications on the MERN stack.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Button variant="primary" size="lg" onClick={scrollToOpenings}>
                <Briefcase className="h-4 w-4" />
                Browse Open Positions
                <ArrowDown className="h-4 w-4" />
              </Button>
              <Button to="/about" variant="outlineWhite" size="lg">
                Our Culture & Values
              </Button>
            </div>
          </div>

          <div className="lg:col-span-5 animate-fade-up">
            <div className="rounded-2xl border border-white/15 bg-white/5 p-6 backdrop-blur-md shadow-2xl space-y-4">
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <span className="text-xs font-semibold uppercase tracking-wider text-blue-200">
                  Live Hiring Snapshot
                </span>
                <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">
                  Active Requisitions
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-white/10 bg-white/5 p-4">
                  <p className="text-xs text-slate-300">Open Roles</p>
                  <p className="mt-1 text-2xl font-bold text-white">{openCount}</p>
                </div>
                <div className="rounded-xl border border-white/10 bg-white/5 p-4">
                  <p className="text-xs text-slate-300">Hiring Teams</p>
                  <p className="mt-1 text-2xl font-bold text-white">{departments.length}</p>
                </div>
              </div>

              <div className="space-y-2 pt-1 text-xs text-slate-300">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-blue-300" />
                  <span>Direct PDF resume autofill during application</span>
                </div>
                <div className="flex items-center gap-2">
                  <Building2 className="h-4 w-4 shrink-0 text-blue-300" />
                  <span>Applications sync directly with our hiring team</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
