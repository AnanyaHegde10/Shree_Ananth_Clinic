import { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  ExternalLink,
  MapPin,
  MessageCircle,
  Navigation,
  Phone,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { CLINIC_PROFILE } from '../data/clinicProfile.ts';
import type { BlockedDateItem, BusinessHourSession, ClinicSettings } from '../types.ts';
import { formatDisplayDate, formatTime12h, validateEmailOptional, validatePhone } from '../utils/booking.ts';

interface LocationContactSectionProps {
  businessHours: BusinessHourSession[];
  blockedDates: BlockedDateItem[];
  settings: ClinicSettings;
}

export function LocationContactSection({
  businessHours,
  blockedDates,
  settings,
}: LocationContactSectionProps) {
  const [mapZoom, setMapZoom] = useState(1);

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const upcomingBlocks = blockedDates.slice(0, 4);

  const handleEnquirySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitted(false);

    if (fullName.trim().length < 2) {
      setError('Please enter your name.');
      return;
    }
    const phoneCheck = validatePhone(phone);
    if (!phoneCheck.valid) {
      setError(phoneCheck.error || 'Enter a valid mobile number.');
      return;
    }
    const emailCheck = validateEmailOptional(email);
    if (!emailCheck.valid) {
      setError(emailCheck.error || 'Enter a valid email address.');
      return;
    }
    if (message.trim().length < 5) {
      setError('Please enter a brief question or message.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/enquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: fullName.trim(),
          phone: phone.trim(),
          email: email.trim(),
          message: message.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Unable to send enquiry.');
      setSubmitted(true);
      setFullName('');
      setPhone('');
      setEmail('');
      setMessage('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Submission failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section id="contact" className="py-16 lg:py-24 bg-[#FAF8F5] border-b border-[#1C241E]/10">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-16">
        {/* Hours & Location Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-5 flex flex-col justify-between bg-white rounded-2xl border border-[#1C241E]/12 p-6 sm:p-8">
            <div>
              <p className="text-xs sm:text-sm font-medium text-[#14532D] mb-2">
                Clinic Hours &amp; Address
              </p>
              <h2 className="font-editorial text-2xl sm:text-3xl font-semibold text-[#1C241E] mb-6">
                Visit Shree Ananth Clinic
              </h2>

              <div className="space-y-3 mb-7 text-sm text-[#465148]">
                <div className="flex items-start gap-2.5">
                  <MapPin className="w-4 h-4 text-[#14532D] mt-1 shrink-0" aria-hidden="true" />
                  <div>
                    <p className="font-medium text-[#1C241E]">{CLINIC_PROFILE.address.line1}</p>
                    <p>{CLINIC_PROFILE.address.line2}</p>
                    <p>{CLINIC_PROFILE.address.cityLine}</p>
                    <p className="text-xs text-[#92622A] mt-1">
                      Landmark: {CLINIC_PROFILE.address.landmark}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 pt-2">
                  <Phone className="w-4 h-4 text-[#14532D] shrink-0" aria-hidden="true" />
                  <a
                    href={`tel:${settings.clinic_phone.replace(/\s+/g, '')}`}
                    className="font-semibold text-[#1C241E] hover:text-[#14532D] tabular-nums"
                  >
                    {settings.clinic_phone}
                  </a>
                </div>
              </div>

              <h3 className="text-sm font-semibold text-[#1C241E] flex items-center gap-2 mb-3">
                <Clock className="w-4 h-4 text-[#14532D]" aria-hidden="true" />
                <span>Weekly Opening Hours</span>
              </h3>

              <dl className="divide-y divide-[#1C241E]/10 border-t border-b border-[#1C241E]/10 text-xs sm:text-sm">
                {businessHours.map((day) => (
                  <div key={day.day_of_week} className="py-2.5 flex items-center justify-between gap-4">
                    <dt className="font-medium text-[#1C241E]">{day.day_name}</dt>
                    <dd className="text-[#465148] text-right tabular-nums">
                      {!day.is_open ? (
                        <span>Closed</span>
                      ) : day.evening_enabled ? (
                        <span>
                          {formatTime12h(day.morning_start)} – {formatTime12h(day.morning_end)} ·{' '}
                          {formatTime12h(day.evening_start)} – {formatTime12h(day.evening_end)}
                        </span>
                      ) : (
                        <span>
                          {formatTime12h(day.morning_start)} – {formatTime12h(day.morning_end)}
                        </span>
                      )}
                    </dd>
                  </div>
                ))}
              </dl>

              {upcomingBlocks.length > 0 && (
                <div className="mt-4 text-xs text-[#465148]">
                  <span className="font-semibold text-[#1C241E]">Upcoming schedule notices: </span>
                  {upcomingBlocks
                    .map((b) => `${formatDisplayDate(b.blocked_date)} (${b.reason})`)
                    .join(', ')}
                </div>
              )}
            </div>

            <div className="mt-7 flex flex-wrap gap-3">
              <a
                href={CLINIC_PROFILE.links.googleMapsDirections}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#14532D] hover:bg-[#114224] rounded-lg transition-colors"
              >
                <Navigation className="w-4 h-4" aria-hidden="true" />
                <span>Get Directions</span>
              </a>
              <a
                href={`https://wa.me/${settings.whatsapp_number}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-[#1C241E] bg-[#FAF8F5] border border-[#1C241E]/15 hover:bg-[#EFECE6] rounded-lg transition-colors"
              >
                <MessageCircle className="w-4 h-4 text-[#14532D]" aria-hidden="true" />
                <span>WhatsApp</span>
              </a>
            </div>
          </div>

          {/* Interactive Local Neighborhood Map Card + Direct Google Maps Links */}
          <div className="lg:col-span-7 flex flex-col justify-between bg-white rounded-2xl border border-[#1C241E]/12 overflow-hidden">
            <div className="px-6 py-4 border-b border-[#1C241E]/10 flex items-center justify-between gap-4">
              <div>
                <div className="text-sm font-semibold text-[#1C241E]">
                  Ananth Nagar Phase 2 · Hebbagodi
                </div>
                <div className="text-xs font-mono text-[#465148] tabular-nums">
                  {CLINIC_PROFILE.coordinates.lat.toFixed(5)}° N,{' '}
                  {CLINIC_PROFILE.coordinates.lng.toFixed(5)}° E
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setMapZoom((z) => Math.max(0.9, Number((z - 0.15).toFixed(2))))}
                  aria-label="Zoom out neighborhood map"
                  className="w-9 h-9 rounded-lg border border-[#1C241E]/12 flex items-center justify-center text-[#1C241E] hover:bg-[#FAF8F5] cursor-pointer"
                >
                  <ZoomOut className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setMapZoom((z) => Math.min(1.4, Number((z + 0.15).toFixed(2))))}
                  aria-label="Zoom in neighborhood map"
                  className="w-9 h-9 rounded-lg border border-[#1C241E]/12 flex items-center justify-center text-[#1C241E] hover:bg-[#FAF8F5] cursor-pointer"
                >
                  <ZoomIn className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="relative flex-1 min-h-[320px] bg-[#EEF2EB] overflow-hidden">
              <svg
                viewBox="0 0 700 420"
                className="w-full h-full transition-transform duration-200"
                style={{ transform: `scale(${mapZoom})` }}
                role="img"
                aria-label="Neighborhood street schematic showing Shree Ananth Clinic at 2nd Cross, 4th Main Road, Ananth Nagar Phase 2 near Hotel Matha Grand"
              >
                <rect width="700" height="420" fill="#ECEFE7" />
                {/* Subtle land blocks */}
                <rect x="35" y="30" width="170" height="120" rx="8" fill="#E3E7DD" />
                <rect x="240" y="30" width="210" height="120" rx="8" fill="#E3E7DD" />
                <rect x="485" y="30" width="180" height="120" rx="8" fill="#E3E7DD" />
                <rect x="35" y="190" width="170" height="185" rx="8" fill="#E3E7DD" />
                <rect x="240" y="190" width="210" height="185" rx="8" fill="#E3E7DD" />
                <rect x="485" y="190" width="180" height="185" rx="8" fill="#E3E7DD" />

                {/* Roads */}
                <path d="M 0 170 H 700" stroke="#FFFFFF" strokeWidth="22" />
                <path d="M 222 0 V 420" stroke="#FFFFFF" strokeWidth="18" />
                <path d="M 468 0 V 420" stroke="#FFFFFF" strokeWidth="14" />
                <path d="M 0 305 H 700" stroke="#FFFFFF" strokeWidth="12" />
                <path d="M 640 0 V 420" stroke="#D5D2C6" strokeWidth="24" />

                {/* Road labels */}
                <text x="80" y="174" fill="#465148" fontSize="11" fontWeight="600">
                  4th Main Road · Ananth Nagar Phase 2
                </text>
                <text x="228" y="95" fill="#465148" fontSize="10" fontWeight="500">
                  2nd Cross Rd
                </text>
                <text x="300" y="309" fill="#465148" fontSize="10" fontWeight="500">
                  Kammasandra Main Rd
                </text>
                <text
                  x="644"
                  y="245"
                  fill="#465148"
                  fontSize="10"
                  fontWeight="600"
                  transform="rotate(-90 644 245)"
                >
                  Hosur Road / NH-44 (Electronic City)
                </text>

                {/* Landmark: Hotel Matha Grand */}
                <circle cx="430" cy="148" r="7" fill="#92622A" />
                <rect x="332" y="114" width="128" height="24" rx="5" fill="#FFFFFF" stroke="#92622A" strokeWidth="1" />
                <text x="396" y="130" textAnchor="middle" fill="#1C241E" fontSize="10" fontWeight="600">
                  Hotel Matha Grand
                </text>

                {/* Clinic Pin */}
                <circle cx="268" cy="212" r="24" fill="#14532D" fillOpacity="0.16" />
                <circle cx="268" cy="212" r="10" fill="#14532D" stroke="#FFFFFF" strokeWidth="3" />
                <rect x="284" y="194" width="154" height="36" rx="7" fill="#14532D" />
                <text x="296" y="210" fill="#FFFFFF" fontSize="11" fontWeight="700">
                  Shree Ananth Clinic
                </text>
                <text x="296" y="223" fill="#D9E8DA" fontSize="9">
                  No. 1001/10 · 2nd Cross
                </text>
              </svg>

              <div className="absolute bottom-4 left-4 right-4 flex flex-wrap items-center justify-between gap-3 bg-white/95 backdrop-blur-xs border border-[#1C241E]/12 rounded-xl px-4 py-3">
                <span className="text-xs sm:text-sm text-[#1C241E] font-medium">
                  Open exact pin &amp; live turn-by-turn navigation on Google Maps
                </span>
                <a
                  href={CLINIC_PROFILE.links.googleMapsProfile}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#14532D] hover:underline whitespace-nowrap"
                >
                  <span>Open in Google Maps</span>
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                </a>
              </div>
            </div>
          </div>
        </div>

        {/* Contact & Enquiry Form */}
        <div className="bg-white rounded-2xl border border-[#1C241E]/12 p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-10">
          <div className="lg:col-span-5">
            <p className="text-xs sm:text-sm font-medium text-[#14532D] mb-2">Direct Contact</p>
            <h3 className="font-editorial text-2xl sm:text-3xl font-semibold text-[#1C241E] mb-4">
              Have a question before booking?
            </h3>
            <p className="text-sm text-[#465148] leading-relaxed mb-6">
              Send a message to the clinic desk for timing inquiries, follow-up coordination, or directions. For
              urgent fever or acute care, please call directly.
            </p>

            <div className="space-y-3">
              <a
                href={`tel:${settings.clinic_phone.replace(/\s+/g, '')}`}
                className="flex items-center justify-between p-4 rounded-xl border border-[#1C241E]/12 hover:bg-[#FAF8F5] transition-colors"
              >
                <div className="flex items-center gap-3">
                  <Phone className="w-4 h-4 text-[#14532D]" aria-hidden="true" />
                  <span className="text-sm font-semibold text-[#1C241E]">Call Clinic Desk</span>
                </div>
                <span className="text-sm text-[#465148] tabular-nums">{settings.clinic_phone}</span>
              </a>

              <a
                href={`https://wa.me/${settings.whatsapp_number}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between p-4 rounded-xl border border-[#1C241E]/12 hover:bg-[#FAF8F5] transition-colors"
              >
                <div className="flex items-center gap-3">
                  <MessageCircle className="w-4 h-4 text-[#14532D]" aria-hidden="true" />
                  <span className="text-sm font-semibold text-[#1C241E]">WhatsApp Message</span>
                </div>
                <span className="text-xs font-medium text-[#14532D]">Open Chat</span>
              </a>
            </div>
          </div>

          <form onSubmit={handleEnquirySubmit} className="lg:col-span-7 space-y-4">
            {error && (
              <div
                role="alert"
                className="p-3.5 rounded-lg border border-red-200 bg-red-50 text-sm text-red-800 flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {submitted && (
              <div
                role="status"
                className="p-3.5 rounded-lg border border-[#14532D]/25 bg-[#F4F8F4] text-sm text-[#14532D] flex items-start gap-2"
              >
                <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
                <span>Thank you. Your enquiry has been saved for the Shree Ananth Clinic desk.</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="enquiry-name" className="block text-sm font-medium text-[#1C241E] mb-1.5">
                  Your Name <span className="text-red-700">*</span>
                </label>
                <input
                  id="enquiry-name"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Full name"
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#1C241E]/20 focus:outline-none focus:border-[#14532D]"
                />
              </div>

              <div>
                <label htmlFor="enquiry-phone" className="block text-sm font-medium text-[#1C241E] mb-1.5">
                  Mobile Number <span className="text-red-700">*</span>
                </label>
                <input
                  id="enquiry-phone"
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="10-digit mobile number"
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#1C241E]/20 tabular-nums focus:outline-none focus:border-[#14532D]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="enquiry-email" className="block text-sm font-medium text-[#1C241E] mb-1.5">
                Email <span className="text-xs font-normal text-[#465148]">(Optional)</span>
              </label>
              <input
                id="enquiry-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#1C241E]/20 focus:outline-none focus:border-[#14532D]"
              />
            </div>

            <div>
              <label htmlFor="enquiry-message" className="block text-sm font-medium text-[#1C241E] mb-1.5">
                Message <span className="text-red-700">*</span>
              </label>
              <textarea
                id="enquiry-message"
                rows={4}
                required
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="How can our clinic assist you?"
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#1C241E]/20 focus:outline-none focus:border-[#14532D]"
              />
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={submitting}
                className="px-6 py-3 text-sm font-semibold text-white bg-[#14532D] hover:bg-[#114224] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
              >
                {submitting ? 'Sending Enquiry...' : 'Send Enquiry'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </section>
  );
}
