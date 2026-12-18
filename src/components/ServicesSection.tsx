import { ArrowUpRight, Clock } from 'lucide-react';
import type { ServiceItem } from '../types.ts';
import { ClinicImage } from './ClinicImage.tsx';

interface ServicesSectionProps {
  services: ServiceItem[];
  loading: boolean;
  onSelectService: (service: ServiceItem) => void;
}

export function ServicesSection({ services, loading, onSelectService }: ServicesSectionProps) {
  return (
    <section id="services" className="py-16 lg:py-24 bg-[#FAF8F5] border-b border-[#1C241E]/10">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl mb-12">
          <p className="text-xs sm:text-sm font-medium text-[#14532D] mb-2">Clinical Services</p>
          <h2 className="font-editorial text-3xl sm:text-4xl font-semibold tracking-tight text-[#1C241E] [text-wrap:balance] mb-4">
            Focused consultations for acute and traditional care.
          </h2>
          <p className="text-base text-[#465148] leading-relaxed">
            Select a consultation type below to view real-time morning and evening appointment availability.
          </p>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {[1, 2, 3, 4].map((idx) => (
              <div
                key={idx}
                className="h-80 rounded-2xl border border-[#1C241E]/10 bg-white animate-pulse"
              />
            ))}
          </div>
        ) : services.length === 0 ? (
          <div className="rounded-2xl border border-[#1C241E]/10 bg-white p-10 text-center text-[#465148]">
            Consultation services are currently being updated. Please call +91 89715 98415 for scheduling.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {services.map((service, index) => (
              <article
                key={service.id}
                className="group flex flex-col rounded-2xl border border-[#1C241E]/10 bg-white overflow-hidden transition-transform duration-200 hover:-translate-y-0.5"
              >
                <div className="aspect-[16/9] w-full overflow-hidden bg-[#ECE9E1]">
                  <ClinicImage
                    src={service.image_url}
                    alt={service.name}
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                    fallbackTitle={service.name}
                  />
                </div>

                <div className="p-6 sm:p-7 flex flex-col flex-1 justify-between">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-[#465148] mb-2 tabular-nums">
                      <span className="font-mono text-[#92622A]">
                        {String(index + 1).padStart(2, '0')}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-[#14532D]" aria-hidden="true" />
                        {service.duration_minutes} min
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {service.price_inr !== null ? `₹${service.price_inr}` : service.price_label}
                      </span>
                    </div>

                    <h3 className="text-xl font-semibold text-[#1C241E] mb-2.5">{service.name}</h3>
                    <p className="text-sm text-[#465148] leading-relaxed mb-6">{service.description}</p>
                  </div>

                  <div className="pt-4 border-t border-[#1C241E]/10 flex items-center justify-between gap-4">
                    <span className="text-xs font-medium text-[#465148]">
                      Dr. N Rajesh Acharya
                    </span>
                    <button
                      type="button"
                      onClick={() => onSelectService(service)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-[#14532D] hover:bg-[#114224] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14532D]"
                    >
                      <span>Book This Service</span>
                      <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
