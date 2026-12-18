import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWhatsAppBookingUrl,
  canModifyAppointment,
  computeAvailableSlots,
  formatTime12h,
  isSafeHttpOrAssetUrl,
  normalizePhone,
  validateEmailOptional,
  validatePhone,
} from './booking';
import type { BusinessHourSession } from '../types';

const mondaySession: BusinessHourSession = {
  id: 2,
  day_of_week: 1,
  day_name: 'Monday',
  is_open: 1,
  morning_start: '10:00',
  morning_end: '13:30',
  evening_enabled: 1,
  evening_start: '17:00',
  evening_end: '21:00',
};

const sundaySession: BusinessHourSession = {
  id: 1,
  day_of_week: 0,
  day_name: 'Sunday',
  is_open: 1,
  morning_start: '10:00',
  morning_end: '13:30',
  evening_enabled: 0,
  evening_start: '17:00',
  evening_end: '21:00',
};

test('generates morning and evening slots on weekdays and morning-only on Sunday', () => {
  const mon = computeAvailableSlots({
    date: '2026-12-21',
    durationMinutes: 30,
    bufferMinutes: 0,
    slotIntervalMinutes: 30,
    businessHour: mondaySession,
    blockedDates: [],
    existingAppointments: [],
  });
  assert.equal(mon.isClosed, false);
  assert.ok(mon.slots.some((s) => s.time === '10:00' && s.session === 'morning'));
  assert.ok(mon.slots.some((s) => s.time === '13:00' && s.session === 'morning'));
  assert.equal(
    mon.slots.some((s) => s.time === '13:30'),
    false,
  );
  assert.ok(mon.slots.some((s) => s.time === '17:00' && s.session === 'evening'));
  assert.ok(mon.slots.some((s) => s.time === '20:30' && s.session === 'evening'));

  const sun = computeAvailableSlots({
    date: '2026-12-20',
    durationMinutes: 30,
    bufferMinutes: 0,
    slotIntervalMinutes: 30,
    businessHour: sundaySession,
    blockedDates: [],
    existingAppointments: [],
  });
  assert.equal(sun.isClosed, false);
  assert.equal(
    sun.slots.some((s) => s.session === 'evening'),
    false,
  );
});

test('prevents double bookings and respects service duration + buffer minutes', () => {
  const res = computeAvailableSlots({
    date: '2026-12-21',
    durationMinutes: 30,
    bufferMinutes: 10,
    slotIntervalMinutes: 15,
    businessHour: mondaySession,
    blockedDates: [],
    existingAppointments: [
      {
        id: 1,
        appointment_date: '2026-12-21',
        start_time: '10:30',
        end_time: '11:00',
        status: 'confirmed',
      },
      {
        id: 2,
        appointment_date: '2026-12-21',
        start_time: '17:00',
        end_time: '17:30',
        status: 'cancelled',
      },
    ],
  });

  const s1000 = res.slots.find((s) => s.time === '10:00');
  const s1015 = res.slots.find((s) => s.time === '10:15');
  const s1030 = res.slots.find((s) => s.time === '10:30');
  const s1115 = res.slots.find((s) => s.time === '11:15');
  const s1700 = res.slots.find((s) => s.time === '17:00');

  // 10:00 + 30m + 10m buffer = 10:40, overlaps 10:30 -> blocked
  assert.equal(s1000?.available, false);
  assert.equal(s1015?.available, false);
  assert.equal(s1030?.available, false);
  // 11:15 is after 11:00 + 10m buffer (11:10) -> available
  assert.equal(s1115?.available, true);
  // Cancelled appointment does not block 17:00
  assert.equal(s1700?.available, true);
});

test('marks full day or partial time range blocked', () => {
  const fullDay = computeAvailableSlots({
    date: '2026-12-25',
    durationMinutes: 30,
    bufferMinutes: 0,
    slotIntervalMinutes: 30,
    businessHour: mondaySession,
    blockedDates: [
      { id: 1, blocked_date: '2026-12-25', start_time: null, end_time: null, reason: 'Public Holiday' },
    ],
    existingAppointments: [],
  });
  assert.equal(fullDay.isClosed, true);
  assert.equal(fullDay.closedReason, 'Public Holiday');

  const partial = computeAvailableSlots({
    date: '2026-12-22',
    durationMinutes: 30,
    bufferMinutes: 0,
    slotIntervalMinutes: 30,
    businessHour: mondaySession,
    blockedDates: [
      { id: 2, blocked_date: '2026-12-22', start_time: '11:00', end_time: '12:30', reason: 'Doctor Rounds' },
    ],
    existingAppointments: [],
  });
  assert.equal(partial.slots.find((s) => s.time === '11:00')?.available, false);
  assert.equal(partial.slots.find((s) => s.time === '12:30')?.available, true);
});

test('validates phone numbers, optional email, safe URLs, and cancellation notice', () => {
  assert.equal(normalizePhone('+91 89715 98415'), '8971598415');
  assert.equal(validatePhone('8971598415').valid, true);
  assert.equal(validatePhone('12345').valid, false);
  assert.equal(validateEmailOptional('').valid, true);
  assert.equal(validateEmailOptional('patient@example.com').valid, true);
  assert.equal(validateEmailOptional('not-an-email').valid, false);
  assert.equal(formatTime12h('17:30'), '5:30 PM');
  assert.equal(isSafeHttpOrAssetUrl('javascript:alert(1)'), false);
  assert.equal(isSafeHttpOrAssetUrl('/src/assets/images/test.jpg'), true);

  const farFuture = canModifyAppointment('2027-01-15', '10:00', 2, Date.UTC(2027, 0, 14, 12, 0));
  assert.equal(farFuture.allowed, true);

  const tooSoon = canModifyAppointment('2027-01-15', '10:00', 2, Date.UTC(2027, 0, 15, 4, 0)); // 09:30 IST
  assert.equal(tooSoon.allowed, false);

  const waUrl = buildWhatsAppBookingUrl({
    whatsappDigits: '918971598415',
    bookingRef: 'SAC-123456',
    patientName: 'Aarav Rao',
    serviceName: 'General Health Consultation',
    date: '2026-12-21',
    time: '10:30',
  });
  assert.ok(waUrl.startsWith('https://wa.me/918971598415?text='));
});
