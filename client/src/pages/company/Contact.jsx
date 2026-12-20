import PageMeta from '../../components/common/PageMeta';
import ContactSection from '../../components/company/ContactSection';
import Button from '../../components/common/Button';

export default function Contact() {
  return (
    <>
      <PageMeta
        title="Contact Us"
        description="Contact HireFlow for platform questions, career support, or enterprise recruitment inquiries."
      />
      <section className="bg-[#0A192F] py-14 text-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 flex flex-wrap items-end justify-between gap-6">
          <div className="max-w-2xl">
            <span className="text-xs font-semibold uppercase tracking-wider text-blue-300">Contact Us</span>
            <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">We&apos;d Love to Hear From You</h1>
            <p className="mt-3 text-sm sm:text-base text-slate-300">
              Submit an enquiry directly to our team or explore open positions on the Careers Portal.
            </p>
          </div>
          <div className="flex gap-3">
            <Button to="/careers" variant="outlineWhite" size="md">
              Explore Careers
            </Button>
            <Button to="/employee/login" variant="primary" size="md">
              Employee Login
            </Button>
          </div>
        </div>
      </section>

      <ContactSection />
    </>
  );
}
