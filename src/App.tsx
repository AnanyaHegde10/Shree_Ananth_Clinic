import { useCallback, useEffect, useState } from 'react';
import { AboutSection } from './components/AboutSection.tsx';
import { AdminDashboard } from './components/AdminDashboard.tsx';
import { BookingSection } from './components/BookingSection.tsx';
import { Footer } from './components/Footer.tsx';
import { GallerySection } from './components/GallerySection.tsx';
import { HeroSection } from './components/HeroSection.tsx';
import { LocationContactSection } from './components/LocationContactSection.tsx';
import { Navbar } from './components/Navbar.tsx';
import { ReviewsSection } from './components/ReviewsSection.tsx';
import { ServicesSection } from './components/ServicesSection.tsx';
import { CLINIC_PROFILE } from './data/clinicProfile.ts';
import type { ClinicBootstrapPayload, ServiceItem } from './types.ts';

const DEFAULT_BOOTSTRAP: ClinicBootstrapPayload = {
  services: [],
  businessHours: [],
  blockedDates: [],
  gallery: [],
  settings: {
    buffer_minutes: 5,
    slot_interval_minutes: 15,
    cancellation_notice_hours: 2,
    max_advance_days: 30,
    auto_confirm: 1,
    clinic_phone: CLINIC_PROFILE.contact.phoneDisplay,
    whatsapp_number: CLINIC_PROFILE.contact.whatsappDigits,
  },
};

export default function App() {
  const [data, setData] = useState<ClinicBootstrapPayload>(DEFAULT_BOOTSTRAP);
  const [loading, setLoading] = useState(true);
  const [preselectedServiceId, setPreselectedServiceId] = useState<number | null>(null);
  const [adminView, setAdminView] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      return window.location.hash === '#admin' || window.location.pathname === '/admin';
    }
    return false;
  });

  const fetchBootstrap = useCallback(async () => {
    try {
      const res = await fetch('/api/clinic/bootstrap');
      if (res.ok) {
        const payload = (await res.json()) as ClinicBootstrapPayload;
        setData(payload);
      }
    } catch {
      // keep existing state on transient error
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchBootstrap();
  }, [fetchBootstrap]);

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleSelectService = (service: ServiceItem) => {
    setPreselectedServiceId(service.id);
    scrollToSection('booking');
  };

  const openAdmin = () => {
    setAdminView(true);
    if (window.location.hash !== '#admin') {
      history.replaceState(null, '', '#admin');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const closeAdmin = () => {
    setAdminView(false);
    if (window.location.hash === '#admin' || window.location.pathname === '/admin') {
      history.replaceState(null, '', '/');
    }
  };

  if (adminView) {
    return <AdminDashboard onClose={closeAdmin} onPublicDataChanged={fetchBootstrap} />;
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F5] text-[#1C241E]">
      <Navbar
        onBookClick={() => scrollToSection('booking')}
        onOpenAdmin={openAdmin}
      />

      <main className="flex-1">
        <HeroSection
          onBookNow={() => scrollToSection('booking')}
          onExploreServices={() => scrollToSection('services')}
        />

        <AboutSection />

        <ServicesSection
          services={data.services}
          loading={loading}
          onSelectService={handleSelectService}
        />

        <BookingSection
          services={data.services}
          businessHours={data.businessHours}
          blockedDates={data.blockedDates}
          settings={data.settings}
          preselectedServiceId={preselectedServiceId}
        />

        <GallerySection images={data.gallery} />

        <ReviewsSection />

        <LocationContactSection
          businessHours={data.businessHours}
          blockedDates={data.blockedDates}
          settings={data.settings}
        />
      </main>

      <Footer
        services={data.services}
        onOpenAdmin={openAdmin}
        onSelectService={handleSelectService}
      />
    </div>
  );
}
