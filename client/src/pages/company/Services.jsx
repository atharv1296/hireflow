import PageMeta from '../../components/common/PageMeta';
import ServicesSection from '../../components/company/ServicesSection';
import CareersCTA from '../../components/company/CareersCTA';
import Button from '../../components/common/Button';
import { ArrowRight } from 'lucide-react';

export default function Services() {
  return (
    <>
      <PageMeta
        title="Services & Capabilities"
        description="Explore HireFlow's recruitment engineering, branded careers portals, smart interview orchestration, and analytics capabilities."
      />
      <section className="bg-[#0A192F] py-14 text-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 flex flex-wrap items-end justify-between gap-6">
          <div className="max-w-2xl">
            <span className="text-xs font-semibold uppercase tracking-wider text-blue-300">Our Services</span>
            <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">
              Recruitment Platform Capabilities & Solutions
            </h1>
            <p className="mt-3 text-sm sm:text-base text-slate-300">
              Comprehensive workflows designed for HR specialists, hiring managers, interviewers, and external applicants.
            </p>
          </div>
          <Button to="/contact" variant="primary" size="md">
            Discuss Your Needs
            <ArrowRight className="h-4 w-4" />
          </Button>
        </div>
      </section>

      <ServicesSection showDetails />
      <CareersCTA />
    </>
  );
}
