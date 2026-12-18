import { ExternalLink, Star } from 'lucide-react';
import { CLINIC_PROFILE } from '../data/clinicProfile.ts';

export function ReviewsSection() {
  return (
    <section id="reviews" className="py-16 lg:py-24 bg-white border-b border-[#1C241E]/10">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-5">
            <p className="text-xs sm:text-sm font-medium text-[#14532D] mb-2">
              Patient Feedback &amp; Reputation
            </p>
            <h2 className="font-editorial text-3xl sm:text-4xl font-semibold tracking-tight text-[#1C241E] [text-wrap:balance] mb-4">
              Rated 4.9 out of 5 across local healthcare directories.
            </h2>
            <p className="text-sm sm:text-base text-[#465148] leading-relaxed mb-6">
              Rather than displaying synthetic quotes, we share our verified directory standing and invite you to
              read patient reviews directly on Google Maps.
            </p>

            <a
              href={CLINIC_PROFILE.links.googleMapsProfile}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-[#1C241E] border border-[#1C241E]/20 hover:bg-[#FAF8F5] rounded-lg transition-colors"
            >
              <span>View Google Maps Listing</span>
              <ExternalLink className="w-4 h-4" aria-hidden="true" />
            </a>
          </div>

          <div className="lg:col-span-7">
            <div className="rounded-2xl border border-[#1C241E]/12 bg-[#FAF8F5] p-6 sm:p-8">
              <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-[#1C241E]/10">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-editorial text-4xl font-semibold text-[#1C241E] tabular-nums">
                      {CLINIC_PROFILE.ratingSummary.score}
                    </span>
                    <div className="flex items-center gap-0.5" aria-label="4.9 out of 5 stars">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <Star
                          key={n}
                          className="w-4 h-4 fill-[#92622A] text-[#92622A]"
                          aria-hidden="true"
                        />
                      ))}
                    </div>
                  </div>
                  <p className="text-xs sm:text-sm text-[#465148] mt-1">
                    Verified directory average · {CLINIC_PROFILE.ratingSummary.sources}
                  </p>
                </div>
                <span className="text-xs font-medium text-[#14532D]">
                  Electronic City · Bengaluru
                </span>
              </div>

              <div className="pt-6 space-y-4">
                <h3 className="text-sm font-semibold text-[#1C241E]">
                  What local patients consistently highlight
                </h3>
                <ul className="space-y-3 text-sm text-[#465148]">
                  {CLINIC_PROFILE.ratingSummary.highlights.map((item) => (
                    <li key={item} className="flex items-start gap-3">
                      <span className="font-mono text-xs text-[#92622A] mt-1">—</span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
