import { CLINIC_PROFILE } from '../data/clinicProfile.ts';
import { ClinicImage } from './ClinicImage.tsx';

export function AboutSection() {
  const pillars = [
    {
      num: '01.',
      title: 'Three Decades of Clinical Judgment',
      body: 'Dr. N Rajesh Acharya completed his BAMS from Gulbarga University in 1995 and has spent over 30 years treating families across everyday illnesses and chronic health concerns.',
    },
    {
      num: '02.',
      title: 'Classical Ayurveda Meets Primary Care',
      body: 'Each consultation weighs immediate symptom relief alongside long-term constitutional balance, gentle herbal support, and practical daily nutrition.',
    },
    {
      num: '03.',
      title: 'Accessible Neighborhood Clinic',
      body: 'Conveniently situated on 4th Main Road in Ananth Nagar Phase 2 near Hotel Matha Grand, with both morning and evening sessions for working households.',
    },
  ];

  return (
    <section id="about" className="py-16 lg:py-24 bg-white border-b border-[#1C241E]/10">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-stretch">
          <div className="lg:col-span-5 flex">
            <div className="w-full rounded-2xl overflow-hidden border border-[#1C241E]/10 bg-[#F1EFEA] min-h-[320px]">
              <ClinicImage
                src={CLINIC_PROFILE.images.about}
                alt="Ayurvedic case journal, stethoscope, and traditional botanical bottles at Shree Ananth Clinic"
                className="w-full h-full object-cover"
                fallbackTitle="Clinical Heritage & Botanical Care"
              />
            </div>
          </div>

          <div className="lg:col-span-7 flex flex-col justify-center">
            <p className="text-xs sm:text-sm font-medium text-[#14532D] mb-3">
              About Shree Ananth Clinic
            </p>
            <h2 className="font-editorial text-3xl sm:text-4xl font-semibold tracking-tight text-[#1C241E] [text-wrap:balance] mb-5">
              Unrushed consultations rooted in experience and neighborhood trust.
            </h2>
            <p className="text-base text-[#465148] leading-relaxed mb-8">
              Patients visit Shree Ananth Clinic for attentive listening, clear diagnoses, and grounded treatment
              plans—whether managing a sudden seasonal fever or seeking steady Ayurvedic care for ongoing wellness.
            </p>

            <div className="divide-y divide-[#1C241E]/10 border-t border-b border-[#1C241E]/10">
              {pillars.map((pillar) => (
                <div key={pillar.num} className="py-5 first:pt-5 last:pb-5">
                  <h3 className="text-base font-semibold text-[#1C241E] mb-1.5">
                    <span className="font-mono text-sm text-[#92622A] mr-2 tabular-nums">{pillar.num}</span>{' '}
                    {pillar.title}
                  </h3>
                  <p className="text-sm text-[#465148] leading-relaxed">{pillar.body}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
