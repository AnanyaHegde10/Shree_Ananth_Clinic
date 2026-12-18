import type {
  AppointmentRecord,
  BlockedDateItem,
  BusinessHourSession,
  TimeSlotOption,
} from '../types.ts';

export function timeToMinutes(hhmm: string): number {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isFinite(h) || !Number.isFinite(m) || h < 0 || h > 23 || m < 0 || m > 59) {
    return -1;
  }
  return h * 60 + m;
}

export function minutesToTime(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.floor(totalMinutes)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function formatTime12h(hhmm: string): string {
  const mins = timeToMinutes(hhmm);
  if (mins < 0) return hhmm;
  const h24 = Math.floor(mins / 60);
  const m = mins % 60;
  const suffix = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function getDayOfWeekFromISODate(dateStr: string): number {
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return -1;
  const [year, month, day] = parts;
  const d = new Date(Date.UTC(year, month - 1, day));
  return d.getUTCDay();
}

export function formatISODate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatDisplayDate(dateStr: string): string {
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return dateStr;
  const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  return d.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function normalizePhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length > 10 && digits.startsWith('91')) {
    return digits.slice(digits.length - 10);
  }
  return digits;
}

export function validatePhone(raw: string): { valid: boolean; normalized: string; error?: string } {
  const digits = raw.replace(/\D/g, '');
  if (digits.length < 10 || digits.length > 13) {
    return { valid: false, normalized: digits, error: 'Enter a valid 10-digit mobile number.' };
  }
  return { valid: true, normalized: normalizePhone(raw) };
}

export function validateEmailOptional(raw: string): { valid: boolean; error?: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { valid: true };
  const ok = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
  return ok ? { valid: true } : { valid: false, error: 'Enter a valid email address or leave blank.' };
}

export function intervalsOverlap(
  startA: number,
  endA: number,
  startB: number,
  endB: number,
): boolean {
  return startA < endB && startB < endA;
}

export interface SlotGenerationParams {
  date: string;
  durationMinutes: number;
  bufferMinutes: number;
  slotIntervalMinutes: number;
  businessHour: BusinessHourSession | undefined;
  blockedDates: BlockedDateItem[];
  existingAppointments: Pick<
    AppointmentRecord,
    'id' | 'appointment_date' | 'start_time' | 'end_time' | 'status'
  >[];
  ignoreAppointmentId?: number;
  nowMinutesToday?: number; // pass current minutes if date === today
}

export function computeAvailableSlots(params: SlotGenerationParams): {
  isClosed: boolean;
  closedReason?: string;
  slots: TimeSlotOption[];
} {
  const {
    date,
    durationMinutes,
    bufferMinutes,
    slotIntervalMinutes,
    businessHour,
    blockedDates,
    existingAppointments,
    ignoreAppointmentId,
    nowMinutesToday,
  } = params;

  if (!businessHour || !businessHour.is_open) {
    return { isClosed: true, closedReason: 'Clinic is closed on this day.', slots: [] };
  }

  const dayBlocks = blockedDates.filter((b) => b.blocked_date === date);
  const fullDayBlock = dayBlocks.find((b) => !b.start_time || !b.end_time);
  if (fullDayBlock) {
    return {
      isClosed: true,
      closedReason: fullDayBlock.reason || 'Clinic is unavailable on this date.',
      slots: [],
    };
  }

  const activeBookings = existingAppointments.filter(
    (appt) =>
      appt.appointment_date === date &&
      appt.status !== 'cancelled' &&
      appt.id !== ignoreAppointmentId,
  );

  const sessions: Array<{ name: 'morning' | 'evening'; start: string; end: string }> = [
    { name: 'morning', start: businessHour.morning_start, end: businessHour.morning_end },
  ];

  if (businessHour.evening_enabled) {
    sessions.push({
      name: 'evening',
      start: businessHour.evening_start,
      end: businessHour.evening_end,
    });
  }

  const interval = Math.max(10, slotIntervalMinutes || 15);
  const duration = Math.max(10, durationMinutes || 20);
  const buffer = Math.max(0, bufferMinutes || 0);
  const slots: TimeSlotOption[] = [];

  for (const session of sessions) {
    const winStart = timeToMinutes(session.start);
    const winEnd = timeToMinutes(session.end);
    if (winStart < 0 || winEnd <= winStart) continue;

    for (let cursor = winStart; cursor + duration <= winEnd; cursor += interval) {
      const slotEnd = cursor + duration;
      const slotEndWithBuffer = slotEnd + buffer;
      const hhmm = minutesToTime(cursor);

      let available = true;
      let reason: string | undefined;

      if (typeof nowMinutesToday === 'number' && cursor <= nowMinutesToday + 15) {
        available = false;
        reason = 'Past time';
      }

      if (available) {
        for (const blk of dayBlocks) {
          if (blk.start_time && blk.end_time) {
            const bStart = timeToMinutes(blk.start_time);
            const bEnd = timeToMinutes(blk.end_time);
            if (bStart >= 0 && bEnd > bStart && intervalsOverlap(cursor, slotEnd, bStart, bEnd)) {
              available = false;
              reason = blk.reason || 'Blocked';
              break;
            }
          }
        }
      }

      if (available) {
        for (const appt of activeBookings) {
          const aStart = timeToMinutes(appt.start_time);
          const aEnd = timeToMinutes(appt.end_time);
          if (
            aStart >= 0 &&
            aEnd > aStart &&
            intervalsOverlap(cursor, slotEndWithBuffer, aStart, aEnd + buffer)
          ) {
            available = false;
            reason = 'Booked';
            break;
          }
        }
      }

      slots.push({
        time: hhmm,
        label: formatTime12h(hhmm),
        session: session.name,
        available,
        reason,
      });
    }
  }

  return { isClosed: false, slots };
}

export function canModifyAppointment(
  appointmentDate: string,
  startTime: string,
  noticeHours: number,
  nowMs = Date.now(),
): { allowed: boolean; reason?: string } {
  const [y, m, d] = appointmentDate.split('-').map(Number);
  const [hh, mm] = startTime.split(':').map(Number);
  if (!y || !m || !d || hh === undefined || mm === undefined) {
    return { allowed: false, reason: 'Invalid appointment timestamp.' };
  }
  // Clinic operates in IST (UTC+05:30)
  const apptUtcMs = Date.UTC(y, m - 1, d, hh, mm) - 330 * 60 * 1000;
  const diffHours = (apptUtcMs - nowMs) / (1000 * 60 * 60);
  if (diffHours < 0) {
    return { allowed: false, reason: 'This appointment time has already passed.' };
  }
  if (diffHours < noticeHours) {
    return {
      allowed: false,
      reason: `Online changes require at least ${noticeHours} hour${noticeHours === 1 ? '' : 's'} notice. Please call the clinic directly.`,
    };
  }
  return { allowed: true };
}

export function generateBookingRef(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i += 1) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return `SAC-${code}`;
}

export function buildWhatsAppBookingUrl(params: {
  whatsappDigits: string;
  bookingRef: string;
  patientName: string;
  serviceName: string;
  date: string;
  time: string;
}): string {
  const message = [
    `Hello Shree Ananth Clinic,`,
    `I have booked an appointment.`,
    `Reference: ${params.bookingRef}`,
    `Patient: ${params.patientName}`,
    `Service: ${params.serviceName}`,
    `Date: ${formatDisplayDate(params.date)}`,
    `Time: ${formatTime12h(params.time)}`,
  ].join('\n');
  return `https://wa.me/${params.whatsappDigits}?text=${encodeURIComponent(message)}`;
}

export function isSafeHttpOrAssetUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/src/assets/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}
