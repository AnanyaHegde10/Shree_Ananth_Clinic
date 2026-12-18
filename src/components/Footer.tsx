import { Lock } from 'lucide-react';
import { CLINIC_PROFILE } from '../data/clinicProfile.ts';
import type { ServiceItem } from '../types.ts';

interface FooterProps {
  services: ServiceItem[];
  onOpenAdmin: () => void;
  onSelectService: (service: ServiceItem) => void;
}

export function Footer({ services, onOpenAdmin, onSelectService }: FooterProps) {
  return (
    <footer className="bg-[#1C241E] text-[#E6E8E4] py-14">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10 pb-10 border-b border-white/12">
          <div className="md:col-span-4 space-y-3">
            <div className="font-editorial text-xl font-semibold text-white">
              {CLINIC_PROFILE.name}
            </div>
            <p className="text-sm text-[#B7BEB8] leading-relaxed">
              {CLINIC_PROFILE.practitioner.name} · {CLINIC_PROFILE.practitioner.credentials}
            </p>
            <p className="text-xs text-[#9AA39C] leading-relaxed">{CLINIC_PROFILE.address.full}</p>
          </div>

          <div className="md:col-span-2 space-y-2.5 text-sm">
            <div className="font-semibold text-white">Navigation</div>
            <ul className="space-y-2 text-[#B7BEB8]">
              <li>
                <a href="#home" className="hover:text-white transition-colors">
                  Home
                </a>
              </li>
              <li>
                <a href="#about" className="hover:text-white transition-colors">
                  About
                </a>
              </li>
              <li>
                <a href="#services" className="hover:text-white transition-colors">
                  Services
                </a>
              </li>
              <li>
                <a href="#booking" className="hover:text-white transition-colors">
                  Book Appointment
                </a>
              </li>
              <li>
                <a href="#contact" className="hover:text-white transition-colors">
                  Contact
                </a>
              </li>
            </ul>
          </div>

          <div className="md:col-span-3 space-y-2.5 text-sm">
            <div className="font-semibold text-white">Services</div>
            <ul className="space-y-2 text-[#B7BEB8]">
              {services.slice(0, 4).map((svc) => (
                <li key={svc.id}>
                  <button
                    type="button"
                    onClick={() => onSelectService(svc)}
                    className="text-left hover:text-white transition-colors cursor-pointer"
                  >
                    {svc.name}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div className="md:col-span-3 space-y-2.5 text-sm">
            <div className="font-semibold text-white">Hours &amp; Desk</div>
            <p className="text-xs text-[#B7BEB8] tabular-nums">
              Mon – Sat: 10:00 AM – 1:30 PM &amp; 5:00 PM – 9:00 PM
            </p>
            <p className="text-xs text-[#B7BEB8] tabular-nums">Sunday: 10:00 AM – 1:30 PM</p>
            <p className="text-xs text-[#B7BEB8] tabular-nums pt-1">
              Phone: {CLINIC_PROFILE.contact.phoneDisplay}
            </p>
            <a
              href={CLINIC_PROFILE.links.googleMapsProfile}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-block text-xs text-[#A7D3B0] hover:underline pt-1"
            >
              Google Maps Profile
            </a>
          </div>
        </div>

        <div className="pt-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#9AA39C]">
          <span>
            © {new Date().getFullYear()} {CLINIC_PROFILE.name}, Bengaluru. All rights reserved.
          </span>
          <button
            type="button"
            onClick={onOpenAdmin}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#B7BEB8] hover:text-white transition-colors cursor-pointer"
          >
            <Lock className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Owner Admin Dashboard</span>
          </button>
        </div>
      </div>
    </footer>
  );
}
