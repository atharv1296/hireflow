import PageMeta from '../../components/common/PageMeta';
import AboutSection from '../../components/company/AboutSection';
import WhyChooseUs from '../../components/company/WhyChooseUs';
import CareersCTA from '../../components/company/CareersCTA';

export default function About() {
  return (
    <>
      <PageMeta
        title="About Us"
        description="Learn about HireFlow's mission, vision, core values, and approach to transparent recruitment software."
      />
      <section className="bg-[#0A192F] py-14 text-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <span className="text-xs font-semibold uppercase tracking-wider text-blue-300">About HireFlow</span>
          <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">
            Designing Dependable Systems for Modern Hiring Teams
          </h1>
          <p className="mt-3 max-w-2xl text-sm sm:text-base text-slate-300">
            Discover our mission, core engineering values, and how we connect candidate experience with internal recruitment rigor.
          </p>
        </div>
      </section>

      <AboutSection />
      <WhyChooseUs />
      <CareersCTA />
    </>
  );
}
