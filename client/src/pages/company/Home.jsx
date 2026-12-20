import PageMeta from '../../components/common/PageMeta';
import HeroSection from '../../components/company/HeroSection';
import AboutSection from '../../components/company/AboutSection';
import ServicesSection from '../../components/company/ServicesSection';
import WhyChooseUs from '../../components/company/WhyChooseUs';
import CareersCTA from '../../components/company/CareersCTA';
import ContactSection from '../../components/company/ContactSection';

export default function Home() {
  return (
    <>
      <PageMeta
        title="Connected Talent & Recruitment Platform"
        description="HireFlow unifies corporate hiring capabilities, a live public careers portal, and a role-based Applicant Tracking System."
      />
      <HeroSection />
      <AboutSection compact />
      <ServicesSection />
      <WhyChooseUs />
      <CareersCTA />
      <ContactSection />
    </>
  );
}
