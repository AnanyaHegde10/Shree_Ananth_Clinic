import { motion } from 'framer-motion';
import { ArrowRight, Calendar, MapPin, Phone, Star } from 'lucide-react';
import { CLINIC_PROFILE } from '../data/clinicProfile.ts';
import { ClinicImage } from './ClinicImage.tsx';

interface HeroSectionProps {
  onBookNow: () => void;
  onExploreServices: () => void;
}

export function HeroSection({ onBookNow, onExploreServices }: HeroSectionProps) {
  return (
    <section id="home" className="relative pt-10 pb-14 lg:pt-14 lg:pb-20 border-b border-[#1C241E]/10">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-6 flex flex-col justify-between py-2"
          >
            <div>
              <p className="text-xs sm:text-sm font-medium text-[#14532D] tracking-wide mb-4">
                Ananth Nagar Phase 2 · Electronic City, Bengaluru
              </p>

              <h1 className="font-editorial text-[clamp(2.25rem,4vw,3.5rem)] leading-[1.12] font-semibold tracking-tight text-[#1C241E] [text-wrap:balance] mb-6">
                Thoughtful Ayurvedic &amp; primary care for everyday family health.
              </h1>

              <p className="text-base sm:text-lg text-[#465148] leading-relaxed max-w-xl mb-8">
                Led by <strong className="font-semibold text-[#1C241E]">{CLINIC_PROFILE.practitioner.name}</strong>,{' '}
                {CLINIC_PROFILE.practitioner.credentials}, Shree Ananth Clinic brings over{' '}
                {CLINIC_PROFILE.practitioner.experienceYears} years of clinical and traditional Ayurvedic experience to
                our Electronic City neighborhood.
              </p>

              <div className="flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={onBookNow}
                  className="inline-flex items-center justify-center gap-2.5 px-6 py-3.5 text-sm sm:text-base font-semibold text-white bg-[#14532D] hover:bg-[#114224] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14532D]"
                >
                  <Calendar className="w-4 h-4" aria-hidden="true" />
                  <span>Book an Appointment</span>
                </button>

                <button
                  type="button"
                  onClick={onExploreServices}
                  className="inline-flex items-center justify-center gap-2 px-5 py-3.5 text-sm sm:text-base font-semibold text-[#1C241E] bg-white hover:bg-[#F1EFEA] border border-[#1C241E]/15 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14532D]"
                >
                  <span>Explore Services</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="mt-10 pt-6 border-t border-[#1C241E]/10 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-[#465148]">
              <a
                href={CLINIC_PROFILE.contact.phoneHref}
                className="inline-flex items-center gap-2 font-medium text-[#1C241E] hover:text-[#14532D] transition-colors"
              >
                <Phone className="w-4 h-4 text-[#14532D]" aria-hidden="true" />
                <span className="tabular-nums">{CLINIC_PROFILE.contact.phoneDisplay}</span>
              </a>
              <span aria-hidden="true" className="text-[#1C241E]/25">
                ·
              </span>
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-[#14532D]" aria-hidden="true" />
                <span>Near Hotel Matha Grand</span>
              </span>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-6 flex"
          >
            <div className="relative w-full rounded-2xl overflow-hidden border border-[#1C241E]/10 bg-[#ECE9E1] min-h-[300px] lg:min-h-[440px]">
              <ClinicImage
                src={CLINIC_PROFILE.images.hero}
                alt="Shree Ananth Clinic sunlit consultation room with natural wood desk and Ayurvedic apothecary"
                className="w-full h-full object-cover"
                fallbackTitle="Shree Ananth Clinic Consultation Suite"
              />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/35 to-transparent p-6 text-white">
                <p className="text-xs font-medium tracking-wide text-white/85 mb-1">
                  Dr. N Rajesh Acharya, BAMS
                </p>
                <p className="text-sm sm:text-base font-medium leading-snug">
                  Morning &amp; evening consultations in Ananth Nagar Phase 2, Bengaluru.
                </p>
              </div>
            </div>
          </motion.div>
        </div>

        {/* Full-width verified trust strip */}
        <div className="mt-10 pt-8 border-t border-[#1C241E]/10 grid grid-cols-2 lg:grid-cols-4 gap-6">
          <div>
            <div className="flex items-center gap-1.5 text-2xl font-semibold text-[#1C241E] tabular-nums">
              <span>{CLINIC_PROFILE.ratingSummary.score}</span>
              <span className="text-base font-normal text-[#465148]">/ {CLINIC_PROFILE.ratingSummary.scale}</span>
              <Star className="w-4 h-4 fill-[#92622A] text-[#92622A]" aria-hidden="true" />
            </div>
            <p className="mt-1 text-xs sm:text-sm text-[#465148]">{CLINIC_PROFILE.ratingSummary.sources}</p>
          </div>

          <div>
            <div className="text-2xl font-semibold text-[#1C241E] tabular-nums">30+ Years</div>
            <p className="mt-1 text-xs sm:text-sm text-[#465148]">Clinical &amp; Ayurvedic practice (since 1995)</p>
          </div>

          <div>
            <div className="text-2xl font-semibold text-[#1C241E] tabular-nums">10:00 AM – 9:00 PM</div>
            <p className="mt-1 text-xs sm:text-sm text-[#465148]">Mon–Sat morning &amp; evening · Sun mornings</p>
          </div>

          <div>
            <div className="text-2xl font-semibold text-[#1C241E]">Electronic City</div>
            <p className="mt-1 text-xs sm:text-sm text-[#465148]">Ananth Nagar Phase 2, Hebbagodi</p>
          </div>
        </div>
      </div>
    </section>
  );
}
