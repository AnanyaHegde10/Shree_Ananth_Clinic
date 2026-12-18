import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar as CalendarIcon,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  MessageCircle,
  RefreshCw,
  Search,
  UserCheck,
} from 'lucide-react';
import { CLINIC_PROFILE } from '../data/clinicProfile.ts';
import type {
  AppointmentRecord,
  BlockedDateItem,
  BusinessHourSession,
  ClinicSettings,
  ServiceItem,
  TimeSlotOption,
} from '../types.ts';
import {
  buildWhatsAppBookingUrl,
  formatDisplayDate,
  formatTime12h,
  getDayOfWeekFromISODate,
  validateEmailOptional,
  validatePhone,
} from '../utils/booking.ts';

interface BookingSectionProps {
  services: ServiceItem[];
  businessHours: BusinessHourSession[];
  blockedDates: BlockedDateItem[];
  settings: ClinicSettings;
  preselectedServiceId: number | null;
}

function getTodayIST(): string {
  const ist = new Date(Date.now() + 330 * 60 * 1000);
  return `${ist.getUTCFullYear()}-${String(ist.getUTCMonth() + 1).padStart(2, '0')}-${String(ist.getUTCDate()).padStart(2, '0')}`;
}

function addDaysISO(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

interface CalendarPickerProps {
  selectedDate: string;
  onSelectDate: (iso: string) => void;
  businessHours: BusinessHourSession[];
  blockedDates: BlockedDateItem[];
  maxAdvanceDays: number;
}

function CalendarPicker({
  selectedDate,
  onSelectDate,
  businessHours,
  blockedDates,
  maxAdvanceDays,
}: CalendarPickerProps) {
  const todayISO = useMemo(() => getTodayIST(), []);
  const maxISO = useMemo(() => addDaysISO(todayISO, maxAdvanceDays), [todayISO, maxAdvanceDays]);

  const initialParts = (selectedDate || todayISO).split('-').map(Number);
  const [viewYear, setViewYear] = useState(initialParts[0]);
  const [viewMonth, setViewMonth] = useState(initialParts[1] - 1); // 0-indexed

  const monthLabel = useMemo(() => {
    const dt = new Date(Date.UTC(viewYear, viewMonth, 1));
    return dt.toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  }, [viewYear, viewMonth]);

  const daysGrid = useMemo(() => {
    const firstDow = new Date(Date.UTC(viewYear, viewMonth, 1)).getUTCDay();
    const totalDays = new Date(Date.UTC(viewYear, viewMonth + 1, 0)).getUTCDate();
    const cells: Array<{ iso: string | null; dayNum?: number }> = [];
    for (let i = 0; i < firstDow; i += 1) {
      cells.push({ iso: null });
    }
    for (let d = 1; d <= totalDays; d += 1) {
      const iso = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({ iso, dayNum: d });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const fullBlockedSet = useMemo(() => {
    const set = new Set<string>();
    for (const b of blockedDates) {
      if (!b.start_time || !b.end_time) {
        set.add(b.blocked_date);
      }
    }
    return set;
  }, [blockedDates]);

  const openDaysSet = useMemo(() => {
    const set = new Set<number>();
    for (const bh of businessHours) {
      if (bh.is_open) set.add(bh.day_of_week);
    }
    return set;
  }, [businessHours]);

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  return (
    <div className="border border-[#1C241E]/12 rounded-xl bg-[#FAF8F5] p-4 sm:p-5">
      <div className="flex items-center justify-between mb-4">
        <h4 className="text-sm font-semibold text-[#1C241E]">{monthLabel}</h4>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={goPrevMonth}
            aria-label="Previous month"
            className="w-9 h-9 inline-flex items-center justify-center rounded-lg border border-[#1C241E]/12 bg-white text-[#1C241E] hover:bg-[#EFECE6] cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={goNextMonth}
            aria-label="Next month"
            className="w-9 h-9 inline-flex items-center justify-center rounded-lg border border-[#1C241E]/12 bg-white text-[#1C241E] hover:bg-[#EFECE6] cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-1 text-center text-xs font-medium text-[#465148] mb-2">
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => (
          <div key={day} className="py-1">
            {day}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1.5">
        {daysGrid.map((cell, idx) => {
          if (!cell.iso) {
            return <div key={`empty-${idx}`} className="h-10" />;
          }
          const iso = cell.iso;
          const dow = getDayOfWeekFromISODate(iso);
          const isPast = iso < todayISO;
          const isTooFar = iso > maxISO;
          const isClosedDay = !openDaysSet.has(dow);
          const isBlocked = fullBlockedSet.has(iso);
          const disabled = isPast || isTooFar || isClosedDay || isBlocked;
          const isSelected = selectedDate === iso;
          const isToday = iso === todayISO;

          return (
            <button
              key={iso}
              type="button"
              disabled={disabled}
              onClick={() => onSelectDate(iso)}
              aria-label={`Select ${formatDisplayDate(iso)}`}
              aria-pressed={isSelected}
              className={`h-10 rounded-lg text-sm font-medium tabular-nums transition-colors ${
                isSelected
                  ? 'bg-[#14532D] text-white font-semibold'
                  : disabled
                    ? 'text-[#465148]/35 bg-transparent cursor-not-allowed line-through'
                    : isToday
                      ? 'bg-white border border-[#14532D] text-[#14532D] hover:bg-[#EEF2EC] cursor-pointer'
                      : 'bg-white border border-[#1C241E]/10 text-[#1C241E] hover:border-[#14532D]/50 hover:bg-[#EEF2EC] cursor-pointer'
              }`}
            >
              {cell.dayNum}
            </button>
          );
        })}
      </div>

      <div className="mt-4 pt-3 border-t border-[#1C241E]/10 flex flex-wrap items-center gap-4 text-xs text-[#465148]">
        <span>Selected: {selectedDate ? formatDisplayDate(selectedDate) : 'Choose a date'}</span>
        <span aria-hidden="true">·</span>
        <span>Bookings open up to {maxAdvanceDays} days ahead</span>
      </div>
    </div>
  );
}

export function BookingSection({
  services,
  businessHours,
  blockedDates,
  settings,
  preselectedServiceId,
}: BookingSectionProps) {
  const [mode, setMode] = useState<'new' | 'manage'>('new');
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);

  const [selectedServiceId, setSelectedServiceId] = useState<number | null>(null);
  const [selectedDate, setSelectedDate] = useState<string>(() => getTodayIST());
  const [selectedSlot, setSelectedSlot] = useState<string>('');

  const [slotsLoading, setSlotsLoading] = useState(false);
  const [slotsError, setSlotsError] = useState('');
  const [slotResponse, setSlotResponse] = useState<{
    isClosed: boolean;
    closedReason?: string;
    slots: TimeSlotOption[];
  }>({ isClosed: false, slots: [] });

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [confirmedBooking, setConfirmedBooking] = useState<AppointmentRecord | null>(null);

  // Manage Booking state
  const [lookupRef, setLookupRef] = useState('');
  const [lookupPhone, setLookupPhone] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState('');
  const [managedAppt, setManagedAppt] = useState<AppointmentRecord | null>(null);
  const [manageMessage, setManageMessage] = useState('');
  const [rescheduleOpen, setRescheduleOpen] = useState(false);
  const [rescheduleDate, setRescheduleDate] = useState(() => getTodayIST());
  const [rescheduleSlots, setRescheduleSlots] = useState<TimeSlotOption[]>([]);
  const [rescheduleSlotsLoading, setRescheduleSlotsLoading] = useState(false);
  const [rescheduleTime, setRescheduleTime] = useState('');
  const [manageActionLoading, setManageActionLoading] = useState(false);

  useEffect(() => {
    if (preselectedServiceId) {
      setMode('new');
      setConfirmedBooking(null);
      setSelectedServiceId(preselectedServiceId);
      setSelectedSlot('');
      setStep(2);
    } else if (!selectedServiceId && services.length > 0) {
      setSelectedServiceId(services[0].id);
    }
  }, [preselectedServiceId, services, selectedServiceId]);

  const selectedService = useMemo(
    () => services.find((s) => s.id === selectedServiceId) || null,
    [services, selectedServiceId],
  );

  // Load real-time slots whenever date or service changes
  useEffect(() => {
    if (!selectedServiceId || !selectedDate) return;
    let active = true;
    setSlotsLoading(true);
    setSlotsError('');

    fetch(`/api/slots?date=${encodeURIComponent(selectedDate)}&serviceId=${selectedServiceId}`)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Unable to load available times.');
        if (active) {
          setSlotResponse(data);
          // Clear slot if no longer available
          const stillOpen = (data.slots as TimeSlotOption[]).some(
            (s) => s.time === selectedSlot && s.available,
          );
          if (!stillOpen) setSelectedSlot('');
        }
      })
      .catch((err: Error) => {
        if (active) setSlotsError(err.message);
      })
      .finally(() => {
        if (active) setSlotsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [selectedDate, selectedServiceId]);

  // Load reschedule slots in Manage Booking
  useEffect(() => {
    if (!rescheduleOpen || !managedAppt) return;
    let active = true;
    setRescheduleSlotsLoading(true);
    fetch(
      `/api/slots?date=${encodeURIComponent(rescheduleDate)}&serviceId=${managedAppt.service_id}&ignoreAppointmentId=${managedAppt.id}`,
    )
      .then((res) => res.json())
      .then((data) => {
        if (active) {
          setRescheduleSlots((data.slots || []).filter((s: TimeSlotOption) => s.available));
          setRescheduleTime('');
        }
      })
      .catch(() => {
        if (active) setRescheduleSlots([]);
      })
      .finally(() => {
        if (active) setRescheduleSlotsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [rescheduleOpen, rescheduleDate, managedAppt]);

  const availableMorningSlots = useMemo(
    () => slotResponse.slots.filter((s) => s.session === 'morning' && s.available),
    [slotResponse.slots],
  );
  const availableEveningSlots = useMemo(
    () => slotResponse.slots.filter((s) => s.session === 'evening' && s.available),
    [slotResponse.slots],
  );

  const handleProceedToSummary = () => {
    setFormError('');
    if (fullName.trim().length < 2) {
      setFormError('Please enter the patient’s full name.');
      return;
    }
    const phoneRes = validatePhone(phone);
    if (!phoneRes.valid) {
      setFormError(phoneRes.error || 'Enter a valid mobile number.');
      return;
    }
    const emailRes = validateEmailOptional(email);
    if (!emailRes.valid) {
      setFormError(emailRes.error || 'Enter a valid email address.');
      return;
    }
    setStep(4);
  };

  const handleConfirmBooking = async () => {
    if (!selectedService || !selectedDate || !selectedSlot) return;
    setSubmitting(true);
    setSubmitError('');
    try {
      const res = await fetch('/api/appointments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          serviceId: selectedService.id,
          date: selectedDate,
          startTime: selectedSlot,
          fullName: fullName.trim(),
          phone: phone.trim(),
          email: email.trim(),
          notes: notes.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not confirm booking.');
      }
      setConfirmedBooking(data.appointment);
      setStep(5);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to confirm appointment.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetFlow = () => {
    setConfirmedBooking(null);
    setSelectedSlot('');
    setNotes('');
    setSubmitError('');
    setFormError('');
    setStep(1);
  };

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setLookupError('');
    setManageMessage('');
    setRescheduleOpen(false);
    setLookupLoading(true);
    try {
      const res = await fetch('/api/appointments/lookup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bookingRef: lookupRef.trim(),
          phone: lookupPhone.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Appointment not found.');
      setManagedAppt(data.appointment);
      setRescheduleDate(data.appointment.appointment_date);
    } catch (err) {
      setManagedAppt(null);
      setLookupError(err instanceof Error ? err.message : 'Lookup failed.');
    } finally {
      setLookupLoading(false);
    }
  };

  const handleCustomerCancel = async () => {
    if (!managedAppt) return;
    setManageActionLoading(true);
    setLookupError('');
    setManageMessage('');
    try {
      const res = await fetch('/api/appointments/customer-cancel', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bookingRef: managedAppt.booking_ref,
          phone: managedAppt.customer_phone,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Unable to cancel appointment.');
      setManagedAppt(data.appointment);
      setManageMessage('Your appointment has been cancelled and the time slot released.');
    } catch (err) {
      setLookupError(err instanceof Error ? err.message : 'Cancellation failed.');
    } finally {
      setManageActionLoading(false);
    }
  };

  const handleCustomerReschedule = async () => {
    if (!managedAppt || !rescheduleTime) return;
    setManageActionLoading(true);
    setLookupError('');
    setManageMessage('');
    try {
      const res = await fetch('/api/appointments/customer-reschedule', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bookingRef: managedAppt.booking_ref,
          phone: managedAppt.customer_phone,
          newDate: rescheduleDate,
          newStartTime: rescheduleTime,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Unable to reschedule.');
      setManagedAppt(data.appointment);
      setRescheduleOpen(false);
      setManageMessage('Appointment rescheduled successfully.');
    } catch (err) {
      setLookupError(err instanceof Error ? err.message : 'Reschedule failed.');
    } finally {
      setManageActionLoading(false);
    }
  };

  const stepLabels = [
    { id: 1, title: '1. Select Service' },
    { id: 2, title: '2. Date & Time' },
    { id: 3, title: '3. Patient Details' },
    { id: 4, title: '4. Review & Confirm' },
  ];

  return (
    <section id="booking" className="py-16 lg:py-24 bg-white border-b border-[#1C241E]/10">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 mb-10">
          <div>
            <p className="text-xs sm:text-sm font-medium text-[#14532D] mb-2">
              Online Scheduling
            </p>
            <h2 className="font-editorial text-3xl sm:text-4xl font-semibold tracking-tight text-[#1C241E] [text-wrap:balance]">
              Book or manage your clinic visit.
            </h2>
          </div>

          <div
            className="inline-flex items-center p-1 bg-[#F1EFEA] rounded-lg border border-[#1C241E]/10 self-start sm:self-auto"
            role="tablist"
            aria-label="Booking mode"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'new'}
              onClick={() => setMode('new')}
              className={`px-4 py-2 text-xs sm:text-sm font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                mode === 'new'
                  ? 'bg-white text-[#1C241E] shadow-xs'
                  : 'text-[#465148] hover:text-[#1C241E]'
              }`}
            >
              Book Appointment
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'manage'}
              onClick={() => setMode('manage')}
              className={`px-4 py-2 text-xs sm:text-sm font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                mode === 'manage'
                  ? 'bg-white text-[#1C241E] shadow-xs'
                  : 'text-[#465148] hover:text-[#1C241E]'
              }`}
            >
              Manage Booking
            </button>
          </div>
        </div>

        {mode === 'new' ? (
          <div className="border border-[#1C241E]/12 rounded-2xl bg-white overflow-hidden">
            {/* Step Progress Bar */}
            {step < 5 && (
              <div className="border-b border-[#1C241E]/10 bg-[#FAF8F5] px-5 sm:px-8 py-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {stepLabels.map((s) => {
                    const isCurrent = step === s.id;
                    const isCompleted = step > s.id;
                    const canJump = s.id < step;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        disabled={!canJump}
                        onClick={() => canJump && setStep(s.id as 1 | 2 | 3 | 4)}
                        className={`text-left px-3 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors ${
                          isCurrent
                            ? 'bg-[#14532D] text-white'
                            : isCompleted
                              ? 'bg-[#EEF2EC] text-[#14532D] hover:bg-[#E2EAD9] cursor-pointer'
                              : 'text-[#465148]/70 cursor-default'
                        }`}
                      >
                        {s.title}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="p-6 sm:p-8 lg:p-10">
              {/* STEP 1: Select Service */}
              {step === 1 && (
                <div>
                  <h3 className="text-xl font-semibold text-[#1C241E] mb-2">
                    Select a consultation service
                  </h3>
                  <p className="text-sm text-[#465148] mb-6">
                    Choose the consultation that best fits your visit so we reserve the right duration.
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-8">
                    {services.map((svc) => {
                      const active = selectedServiceId === svc.id;
                      return (
                        <button
                          key={svc.id}
                          type="button"
                          onClick={() => setSelectedServiceId(svc.id)}
                          aria-pressed={active}
                          className={`text-left p-5 rounded-xl border transition-colors cursor-pointer ${
                            active
                              ? 'border-[#14532D] bg-[#F4F8F4]'
                              : 'border-[#1C241E]/12 bg-white hover:border-[#14532D]/40'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 text-xs text-[#465148] mb-1.5 tabular-nums">
                            <span>{svc.duration_minutes} minutes</span>
                            <span>{svc.price_inr !== null ? `₹${svc.price_inr}` : svc.price_label}</span>
                          </div>
                          <div className="text-base font-semibold text-[#1C241E] mb-1">{svc.name}</div>
                          <p className="text-xs sm:text-sm text-[#465148] line-clamp-2">
                            {svc.description}
                          </p>
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={!selectedServiceId}
                      onClick={() => setStep(2)}
                      className="px-6 py-3 text-sm font-semibold text-white bg-[#14532D] hover:bg-[#114224] disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
                    >
                      Continue to Date &amp; Time
                    </button>
                  </div>
                </div>
              )}

              {/* STEP 2: Calendar & Real-Time Slots */}
              {step === 2 && (
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
                    <div>
                      <h3 className="text-xl font-semibold text-[#1C241E]">
                        Choose date &amp; available time slot
                      </h3>
                      <p className="text-sm text-[#465148] mt-1">
                        {selectedService?.name} · {selectedService?.duration_minutes} min
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setStep(1)}
                      className="text-sm font-medium text-[#14532D] hover:underline cursor-pointer"
                    >
                      Change service
                    </button>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                    <div className="lg:col-span-6">
                      <CalendarPicker
                        selectedDate={selectedDate}
                        onSelectDate={(iso) => setSelectedDate(iso)}
                        businessHours={businessHours}
                        blockedDates={blockedDates}
                        maxAdvanceDays={settings.max_advance_days}
                      />
                    </div>

                    <div className="lg:col-span-6 flex flex-col justify-between">
                      <div>
                        <h4 className="text-sm font-semibold text-[#1C241E] mb-3">
                          Available Times for {formatDisplayDate(selectedDate)}
                        </h4>

                        {slotsLoading ? (
                          <div className="grid grid-cols-3 gap-2.5">
                            {[1, 2, 3, 4, 5, 6].map((n) => (
                              <div
                                key={n}
                                className="h-10 rounded-lg bg-[#F1EFEA] animate-pulse"
                              />
                            ))}
                          </div>
                        ) : slotsError ? (
                          <div className="p-4 rounded-xl border border-red-200 bg-red-50 text-sm text-red-800 flex items-start gap-2.5">
                            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                            <span>{slotsError}</span>
                          </div>
                        ) : slotResponse.isClosed ? (
                          <div className="p-5 rounded-xl border border-[#1C241E]/12 bg-[#FAF8F5] text-sm text-[#465148]">
                            {slotResponse.closedReason || 'No consultations on this date. Please select another day.'}
                          </div>
                        ) : availableMorningSlots.length === 0 && availableEveningSlots.length === 0 ? (
                          <div className="p-5 rounded-xl border border-[#1C241E]/12 bg-[#FAF8F5] text-sm text-[#465148]">
                            All appointment slots for {formatDisplayDate(selectedDate)} are currently booked. Please select another date.
                          </div>
                        ) : (
                          <div className="space-y-5">
                            {availableMorningSlots.length > 0 && (
                              <div>
                                <p className="text-xs font-semibold text-[#465148] mb-2">
                                  Morning Session
                                </p>
                                <div className="grid grid-cols-3 gap-2">
                                  {availableMorningSlots.map((slot) => {
                                    const picked = selectedSlot === slot.time;
                                    return (
                                      <button
                                        key={slot.time}
                                        type="button"
                                        onClick={() => setSelectedSlot(slot.time)}
                                        aria-pressed={picked}
                                        className={`py-2.5 px-3 rounded-lg text-xs sm:text-sm font-medium tabular-nums border transition-colors cursor-pointer ${
                                          picked
                                            ? 'bg-[#14532D] text-white border-[#14532D]'
                                            : 'bg-white text-[#1C241E] border-[#1C241E]/15 hover:border-[#14532D]'
                                        }`}
                                      >
                                        {slot.label}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            )}

                            {availableEveningSlots.length > 0 && (
                              <div>
                                <p className="text-xs font-semibold text-[#465148] mb-2">
                                  Evening Session
                                </p>
                                <div className="grid grid-cols-3 gap-2">
                                  {availableEveningSlots.map((slot) => {
                                    const picked = selectedSlot === slot.time;
                                    return (
                                      <button
                                        key={slot.time}
                                        type="button"
                                        onClick={() => setSelectedSlot(slot.time)}
                                        aria-pressed={picked}
                                        className={`py-2.5 px-3 rounded-lg text-xs sm:text-sm font-medium tabular-nums border transition-colors cursor-pointer ${
                                          picked
                                            ? 'bg-[#14532D] text-white border-[#14532D]'
                                            : 'bg-white text-[#1C241E] border-[#1C241E]/15 hover:border-[#14532D]'
                                        }`}
                                      >
                                        {slot.label}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="mt-8 pt-5 border-t border-[#1C241E]/10 flex items-center justify-between gap-4">
                        <button
                          type="button"
                          onClick={() => setStep(1)}
                          className="px-4 py-2.5 text-sm font-medium text-[#465148] hover:text-[#1C241E] cursor-pointer"
                        >
                          Back
                        </button>
                        <button
                          type="button"
                          disabled={!selectedSlot}
                          onClick={() => setStep(3)}
                          className="px-6 py-3 text-sm font-semibold text-white bg-[#14532D] hover:bg-[#114224] disabled:opacity-45 disabled:cursor-not-allowed rounded-lg transition-colors cursor-pointer"
                        >
                          Continue to Details
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* STEP 3: Patient Details */}
              {step === 3 && (
                <div className="max-w-xl">
                  <h3 className="text-xl font-semibold text-[#1C241E] mb-2">
                    Patient contact details
                  </h3>
                  <p className="text-sm text-[#465148] mb-6">
                    Selected: <strong className="text-[#1C241E]">{selectedService?.name}</strong> on{' '}
                    <strong className="text-[#1C241E]">{formatDisplayDate(selectedDate)}</strong> at{' '}
                    <strong className="text-[#1C241E]">{formatTime12h(selectedSlot)}</strong>
                  </p>

                  {formError && (
                    <div
                      role="alert"
                      className="mb-5 p-3.5 rounded-lg border border-red-200 bg-red-50 text-sm text-red-800 flex items-start gap-2"
                    >
                      <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                      <span>{formError}</span>
                    </div>
                  )}

                  <div className="space-y-4">
                    <div>
                      <label htmlFor="booking-fullname" className="block text-sm font-medium text-[#1C241E] mb-1.5">
                        Full Name <span className="text-red-700">*</span>
                      </label>
                      <input
                        id="booking-fullname"
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="e.g., Ananya Hegade"
                        className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#1C241E]/20 bg-white focus:outline-none focus:border-[#14532D]"
                      />
                    </div>

                    <div>
                      <label htmlFor="booking-phone" className="block text-sm font-medium text-[#1C241E] mb-1.5">
                        Mobile Number <span className="text-red-700">*</span>
                      </label>
                      <input
                        id="booking-phone"
                        type="tel"
                        required
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="10-digit mobile number (e.g., 9876543210)"
                        className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#1C241E]/20 bg-white tabular-nums focus:outline-none focus:border-[#14532D]"
                      />
                    </div>

                    <div>
                      <label htmlFor="booking-email" className="block text-sm font-medium text-[#1C241E] mb-1.5">
                        Email Address <span className="text-xs font-normal text-[#465148]">(Optional)</span>
                      </label>
                      <input
                        id="booking-email"
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@example.com"
                        className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#1C241E]/20 bg-white focus:outline-none focus:border-[#14532D]"
                      />
                    </div>

                    <div>
                      <label htmlFor="booking-notes" className="block text-sm font-medium text-[#1C241E] mb-1.5">
                        Symptoms or Notes <span className="text-xs font-normal text-[#465148]">(Optional)</span>
                      </label>
                      <textarea
                        id="booking-notes"
                        rows={3}
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="Briefly mention symptoms or preferred follow-up details..."
                        className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#1C241E]/20 bg-white focus:outline-none focus:border-[#14532D]"
                      />
                    </div>
                  </div>

                  <div className="mt-8 flex items-center justify-between gap-4">
                    <button
                      type="button"
                      onClick={() => setStep(2)}
                      className="px-4 py-2.5 text-sm font-medium text-[#465148] hover:text-[#1C241E] cursor-pointer"
                    >
                      Back
                    </button>
                    <button
                      type="button"
                      onClick={handleProceedToSummary}
                      className="px-6 py-3 text-sm font-semibold text-white bg-[#14532D] hover:bg-[#114224] rounded-lg transition-colors cursor-pointer"
                    >
                      Review Summary
                    </button>
                  </div>
                </div>
              )}

              {/* STEP 4: Review Summary & Confirm */}
              {step === 4 && selectedService && (
                <div className="max-w-xl">
                  <h3 className="text-xl font-semibold text-[#1C241E] mb-2">
                    Review your appointment summary
                  </h3>
                  <p className="text-sm text-[#465148] mb-6">
                    Confirm the details below to reserve your slot with Dr. N Rajesh Acharya.
                  </p>

                  {submitError && (
                    <div
                      role="alert"
                      className="mb-5 p-3.5 rounded-lg border border-red-200 bg-red-50 text-sm text-red-800 flex items-start gap-2"
                    >
                      <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                      <span>{submitError}</span>
                    </div>
                  )}

                  <dl className="divide-y divide-[#1C241E]/10 border-t border-b border-[#1C241E]/10 text-sm">
                    <div className="py-3 flex justify-between gap-4">
                      <dt className="text-[#465148]">Service</dt>
                      <dd className="font-semibold text-[#1C241E] text-right">{selectedService.name}</dd>
                    </div>
                    <div className="py-3 flex justify-between gap-4">
                      <dt className="text-[#465148]">Date &amp; Time</dt>
                      <dd className="font-semibold text-[#1C241E] text-right tabular-nums">
                        {formatDisplayDate(selectedDate)} · {formatTime12h(selectedSlot)}
                      </dd>
                    </div>
                    <div className="py-3 flex justify-between gap-4">
                      <dt className="text-[#465148]">Duration &amp; Fee</dt>
                      <dd className="font-medium text-[#1C241E] text-right tabular-nums">
                        {selectedService.duration_minutes} min ·{' '}
                        {selectedService.price_inr !== null
                          ? `₹${selectedService.price_inr}`
                          : selectedService.price_label}
                      </dd>
                    </div>
                    <div className="py-3 flex justify-between gap-4">
                      <dt className="text-[#465148]">Patient Name</dt>
                      <dd className="font-medium text-[#1C241E] text-right">{fullName}</dd>
                    </div>
                    <div className="py-3 flex justify-between gap-4">
                      <dt className="text-[#465148]">Mobile Number</dt>
                      <dd className="font-medium text-[#1C241E] text-right tabular-nums">{phone}</dd>
                    </div>
                    {email && (
                      <div className="py-3 flex justify-between gap-4">
                        <dt className="text-[#465148]">Email</dt>
                        <dd className="font-medium text-[#1C241E] text-right">{email}</dd>
                      </div>
                    )}
                    {notes && (
                      <div className="py-3 flex justify-between gap-4">
                        <dt className="text-[#465148]">Notes</dt>
                        <dd className="font-medium text-[#1C241E] text-right max-w-xs">{notes}</dd>
                      </div>
                    )}
                  </dl>

                  <p className="mt-4 text-xs text-[#465148]">
                    Cancellation &amp; rescheduling policy: Online changes are permitted up to{' '}
                    {settings.cancellation_notice_hours} hours before your visit.
                  </p>

                  <div className="mt-8 flex items-center justify-between gap-4">
                    <button
                      type="button"
                      onClick={() => setStep(3)}
                      className="px-4 py-2.5 text-sm font-medium text-[#465148] hover:text-[#1C241E] cursor-pointer"
                    >
                      Edit Details
                    </button>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={handleConfirmBooking}
                      className="px-7 py-3 text-sm font-semibold text-white bg-[#14532D] hover:bg-[#114224] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
                    >
                      {submitting ? 'Confirming Appointment...' : 'Confirm Appointment'}
                    </button>
                  </div>
                </div>
              )}

              {/* STEP 5: Confirmation Screen */}
              {step === 5 && confirmedBooking && (
                <div className="max-w-xl" data-testid="booking-confirmation">
                  <div className="flex items-center gap-3 text-[#14532D] mb-4">
                    <CheckCircle2 className="w-7 h-7 shrink-0" aria-hidden="true" />
                    <h3 className="font-editorial text-2xl sm:text-3xl font-semibold text-[#1C241E]">
                      {confirmedBooking.status === 'confirmed'
                        ? 'Appointment Confirmed'
                        : 'Appointment Request Received'}
                    </h3>
                  </div>

                  <p className="text-sm text-[#465148] mb-6">
                    Save your booking reference below to reschedule or cancel online anytime.
                  </p>

                  <div className="p-5 rounded-xl bg-[#FAF8F5] border border-[#1C241E]/12 mb-6">
                    <div className="text-xs font-medium text-[#465148] mb-1">Booking Reference</div>
                    <div
                      className="font-mono text-2xl font-semibold text-[#14532D] tracking-wide tabular-nums"
                      data-testid="confirmed-booking-ref"
                    >
                      {confirmedBooking.booking_ref}
                    </div>
                  </div>

                  <dl className="divide-y divide-[#1C241E]/10 border-t border-b border-[#1C241E]/10 text-sm mb-6">
                    <div className="py-2.5 flex justify-between gap-4">
                      <dt className="text-[#465148]">Service</dt>
                      <dd className="font-medium text-[#1C241E]">{confirmedBooking.service_name}</dd>
                    </div>
                    <div className="py-2.5 flex justify-between gap-4">
                      <dt className="text-[#465148]">Date &amp; Time</dt>
                      <dd className="font-medium text-[#1C241E] tabular-nums">
                        {formatDisplayDate(confirmedBooking.appointment_date)} ·{' '}
                        {formatTime12h(confirmedBooking.start_time)}
                      </dd>
                    </div>
                    <div className="py-2.5 flex justify-between gap-4">
                      <dt className="text-[#465148]">Patient</dt>
                      <dd className="font-medium text-[#1C241E]">
                        {confirmedBooking.customer_name} ({confirmedBooking.customer_phone})
                      </dd>
                    </div>
                    <div className="py-2.5 flex justify-between gap-4">
                      <dt className="text-[#465148]">Clinic Address</dt>
                      <dd className="font-medium text-[#1C241E] text-right max-w-xs">
                        {CLINIC_PROFILE.address.line1}, {CLINIC_PROFILE.address.line2}
                      </dd>
                    </div>
                  </dl>

                  <div className="flex flex-wrap items-center gap-3">
                    <a
                      href={buildWhatsAppBookingUrl({
                        whatsappDigits: settings.whatsapp_number,
                        bookingRef: confirmedBooking.booking_ref,
                        patientName: confirmedBooking.customer_name,
                        serviceName: confirmedBooking.service_name,
                        date: confirmedBooking.appointment_date,
                        time: confirmedBooking.start_time,
                      })}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-[#14532D] hover:bg-[#114224] rounded-lg transition-colors"
                    >
                      <MessageCircle className="w-4 h-4" aria-hidden="true" />
                      <span>Send Confirmation on WhatsApp</span>
                    </a>

                    <button
                      type="button"
                      onClick={() => {
                        setLookupRef(confirmedBooking.booking_ref);
                        setLookupPhone(confirmedBooking.customer_phone);
                        setManagedAppt(confirmedBooking);
                        setRescheduleDate(confirmedBooking.appointment_date);
                        setMode('manage');
                      }}
                      className="px-4 py-3 text-sm font-medium text-[#1C241E] border border-[#1C241E]/15 hover:bg-[#FAF8F5] rounded-lg cursor-pointer"
                    >
                      Manage Booking
                    </button>

                    <button
                      type="button"
                      onClick={handleResetFlow}
                      className="px-4 py-3 text-sm font-medium text-[#465148] hover:text-[#1C241E] cursor-pointer"
                    >
                      Book Another
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : (
          /* MANAGE EXISTING BOOKING */
          <div className="border border-[#1C241E]/12 rounded-2xl bg-white p-6 sm:p-8 lg:p-10">
            <h3 className="text-xl font-semibold text-[#1C241E] mb-2">
              Find, reschedule, or cancel an appointment
            </h3>
            <p className="text-sm text-[#465148] mb-6">
              Enter your booking reference (e.g., <span className="font-mono">SAC-XXXXXX</span>) and the
              mobile number used during booking.
            </p>

            <form onSubmit={handleLookup} className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
              <div>
                <label htmlFor="lookup-ref" className="block text-xs font-medium text-[#465148] mb-1">
                  Booking Reference
                </label>
                <input
                  id="lookup-ref"
                  type="text"
                  required
                  value={lookupRef}
                  onChange={(e) => setLookupRef(e.target.value)}
                  placeholder="SAC-XXXXXX"
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#1C241E]/20 font-mono uppercase focus:outline-none focus:border-[#14532D]"
                />
              </div>

              <div>
                <label htmlFor="lookup-phone" className="block text-xs font-medium text-[#465148] mb-1">
                  Mobile Number
                </label>
                <input
                  id="lookup-phone"
                  type="tel"
                  required
                  value={lookupPhone}
                  onChange={(e) => setLookupPhone(e.target.value)}
                  placeholder="10-digit mobile number"
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#1C241E]/20 tabular-nums focus:outline-none focus:border-[#14532D]"
                />
              </div>

              <div className="flex items-end">
                <button
                  type="submit"
                  disabled={lookupLoading}
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#14532D] hover:bg-[#114224] rounded-lg transition-colors cursor-pointer"
                >
                  <Search className="w-4 h-4" aria-hidden="true" />
                  <span>{lookupLoading ? 'Searching...' : 'Find Booking'}</span>
                </button>
              </div>
            </form>

            {lookupError && (
              <div
                role="alert"
                className="mb-5 p-3.5 rounded-lg border border-red-200 bg-red-50 text-sm text-red-800 flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                <span>{lookupError}</span>
              </div>
            )}

            {manageMessage && (
              <div className="mb-5 p-3.5 rounded-lg border border-[#14532D]/25 bg-[#F4F8F4] text-sm text-[#14532D] flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
                <span>{manageMessage}</span>
              </div>
            )}

            {managedAppt && (
              <div className="border-t border-[#1C241E]/10 pt-6">
                <div className="flex flex-wrap items-start justify-between gap-4 mb-4">
                  <div>
                    <div className="text-xs font-mono text-[#465148]">
                      Ref: {managedAppt.booking_ref} · Status:{' '}
                      <span className="font-semibold capitalize text-[#1C241E]">
                        {managedAppt.status}
                      </span>
                    </div>
                    <h4 className="text-lg font-semibold text-[#1C241E] mt-1">
                      {managedAppt.service_name}
                    </h4>
                  </div>

                  {managedAppt.status !== 'cancelled' && managedAppt.status !== 'completed' && (
                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => setRescheduleOpen((v) => !v)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-medium text-[#1C241E] border border-[#1C241E]/20 hover:bg-[#FAF8F5] rounded-lg cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Reschedule</span>
                      </button>

                      <button
                        type="button"
                        disabled={manageActionLoading}
                        onClick={handleCustomerCancel}
                        className="px-4 py-2 text-xs sm:text-sm font-medium text-red-700 border border-red-200 hover:bg-red-50 rounded-lg cursor-pointer"
                      >
                        Cancel Appointment
                      </button>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm text-[#465148]">
                  <div className="flex items-center gap-2">
                    <CalendarIcon className="w-4 h-4 text-[#14532D]" aria-hidden="true" />
                    <span>{formatDisplayDate(managedAppt.appointment_date)}</span>
                  </div>
                  <div className="flex items-center gap-2 tabular-nums">
                    <Clock className="w-4 h-4 text-[#14532D]" aria-hidden="true" />
                    <span>{formatTime12h(managedAppt.start_time)}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <UserCheck className="w-4 h-4 text-[#14532D]" aria-hidden="true" />
                    <span>{managedAppt.customer_name}</span>
                  </div>
                </div>

                {rescheduleOpen && (
                  <div className="mt-6 pt-6 border-t border-[#1C241E]/10 space-y-4">
                    <h5 className="text-sm font-semibold text-[#1C241E]">
                      Select new date and time
                    </h5>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label htmlFor="reschedule-date" className="block text-xs text-[#465148] mb-1">
                          New Date
                        </label>
                        <input
                          id="reschedule-date"
                          type="date"
                          min={getTodayIST()}
                          value={rescheduleDate}
                          onChange={(e) => setRescheduleDate(e.target.value)}
                          className="w-full px-3.5 py-2 text-sm rounded-lg border border-[#1C241E]/20"
                        />
                      </div>

                      <div>
                        <span className="block text-xs text-[#465148] mb-1">Available Times</span>
                        {rescheduleSlotsLoading ? (
                          <div className="text-xs text-[#465148] py-2">Loading slots...</div>
                        ) : rescheduleSlots.length === 0 ? (
                          <div className="text-xs text-[#465148] py-2">
                            No available slots on this date.
                          </div>
                        ) : (
                          <div className="flex flex-wrap gap-2">
                            {rescheduleSlots.map((slot) => (
                              <button
                                key={slot.time}
                                type="button"
                                onClick={() => setRescheduleTime(slot.time)}
                                className={`px-3 py-1.5 rounded-md text-xs font-medium tabular-nums border cursor-pointer ${
                                  rescheduleTime === slot.time
                                    ? 'bg-[#14532D] text-white border-[#14532D]'
                                    : 'bg-white text-[#1C241E] border-[#1C241E]/20'
                                }`}
                              >
                                {slot.label}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex justify-end gap-3">
                      <button
                        type="button"
                        onClick={() => setRescheduleOpen(false)}
                        className="px-4 py-2 text-xs font-medium text-[#465148] cursor-pointer"
                      >
                        Close
                      </button>
                      <button
                        type="button"
                        disabled={!rescheduleTime || manageActionLoading}
                        onClick={handleCustomerReschedule}
                        className="px-5 py-2 text-xs font-semibold text-white bg-[#14532D] hover:bg-[#114224] disabled:opacity-50 rounded-lg cursor-pointer"
                      >
                        Save New Time
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
