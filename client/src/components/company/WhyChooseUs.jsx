import { Award, CheckCircle2, MessageSquare, Sparkles, TrendingUp, Users } from 'lucide-react';
import { COMPANY } from '../../config/company';
import SectionHeading from '../common/SectionHeading';

const ICONS = {
  Sparkles,
  Award,
  Users,
  CheckCircle2,
  MessageSquare,
  TrendingUp,
};

export default function WhyChooseUs() {
  return (
    <section className="py-16 sm:py-20 bg-white">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-12">
        <SectionHeading
          eyebrow="Why Choose HireFlow"
          title="Engineered for Accuracy, Collaboration, and Accountability"
          subtitle="Built with dependable engineering practices and clean user workflows across every stage of recruitment."
        />

        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {COMPANY.whyChooseUs.map((item) => {
            const Icon = ICONS[item.icon] || CheckCircle2;
            return (
              <div
                key={item.title}
                className="rounded-xl border border-slate-200 bg-slate-50/50 p-6 transition hover:bg-white hover:shadow-sm"
              >
                <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-lg bg-[#0A192F] text-blue-300">
                  <Icon className="h-4.5 w-4.5" />
                </div>
                <h3 className="text-sm font-bold text-[#0A192F]">{item.title}</h3>
                <p className="mt-1.5 text-xs sm:text-sm text-slate-600 leading-relaxed">{item.description}</p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
