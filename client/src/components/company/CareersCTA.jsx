import { ArrowRight, Briefcase } from 'lucide-react';
import Button from '../common/Button';

export default function CareersCTA() {
  return (
    <section className="bg-gradient-to-r from-[#0A192F] to-[#132B4D] py-16 text-white">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col items-start justify-between gap-8 rounded-2xl border border-white/10 bg-white/5 p-8 sm:p-12 lg:flex-row lg:items-center">
          <div className="max-w-2xl space-y-3">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-500/20 px-3 py-1 text-xs font-semibold text-blue-200">
              <Briefcase className="h-3.5 w-3.5" />
              Careers at HireFlow
            </span>
            <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">Build Your Future With Us.</h2>
            <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
              We value continuous learning, direct ownership, and collaborative engineering. Explore our live openings
              and apply directly through the HireFlow Careers Portal.
            </p>
          </div>

          <div className="flex flex-wrap gap-3 shrink-0">
            <Button to="/careers" variant="primary" size="lg">
              Explore Open Positions
              <ArrowRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}
