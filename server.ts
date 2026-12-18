import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';
import { db } from './src/server/db.ts';
import {
  deleteAppointmentFromSupabase,
  fetchAppointmentsFromSupabase,
  fetchEnquiriesFromSupabase,
  syncAppointmentToSupabase,
  syncEnquiryToSupabase,
} from './src/server/supabase.ts';
import type {
  AppointmentRecord,
  AppointmentStatus,
  BlockedDateItem,
  BusinessHourSession,
  ClinicSettings,
  GalleryImageItem,
  ServiceItem,
} from './src/types.ts';
import {
  canModifyAppointment,
  computeAvailableSlots,
  generateBookingRef,
  getDayOfWeekFromISODate,
  isSafeHttpOrAssetUrl,
  minutesToTime,
  normalizePhone,
  timeToMinutes,
  validateEmailOptional,
  validatePhone,
} from './src/utils/booking.ts';

dotenv.config();

const app = express();
app.use(express.json({ limit: '1mb' }));

const SESSION_SECRET = process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

function getNowIST(): { todayISO: string; minutesNow: number } {
  const istNow = new Date(Date.now() + 330 * 60 * 1000);
  const y = istNow.getUTCFullYear();
  const m = String(istNow.getUTCMonth() + 1).padStart(2, '0');
  const d = String(istNow.getUTCDate()).padStart(2, '0');
  const minutesNow = istNow.getUTCHours() * 60 + istNow.getUTCMinutes();
  return { todayISO: `${y}-${m}-${d}`, minutesNow };
}

function signAdminToken(username: string): string {
  const payload = Buffer.from(
    JSON.stringify({
      sub: username,
      role: 'admin',
      exp: Date.now() + 12 * 60 * 60 * 1000,
    }),
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyAdminToken(token: string): { sub: string; role: string } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      sub: string;
      role: string;
      exp: number;
    };
    if (parsed.exp < Date.now() || parsed.role !== 'admin') return null;
    return { sub: parsed.sub, role: parsed.role };
  } catch {
    return null;
  }
}

function requireAdminAuth(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Administrator sign-in required.' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  const session = verifyAdminToken(token);
  if (!session) {
    res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
    return;
  }
  next();
}

function getClinicSettings(): ClinicSettings {
  return db.prepare('SELECT * FROM clinic_settings WHERE id = 1').get() as unknown as ClinicSettings;
}

function getBusinessHourForDate(dateStr: string): BusinessHourSession | undefined {
  const dow = getDayOfWeekFromISODate(dateStr);
  if (dow < 0) return undefined;
  return db
    .prepare('SELECT * FROM business_hours WHERE day_of_week = ?')
    .get(dow) as unknown as BusinessHourSession | undefined;
}

function getAppointmentDetailById(id: number): AppointmentRecord | undefined {
  return db
    .prepare(
      `SELECT
        a.*,
        s.name AS service_name,
        s.duration_minutes AS duration_minutes,
        s.price_inr AS price_inr,
        s.price_label AS price_label,
        c.full_name AS customer_name,
        c.phone AS customer_phone,
        c.email AS customer_email
      FROM appointments a
      JOIN services s ON s.id = a.service_id
      JOIN customers c ON c.id = a.customer_id
      WHERE a.id = ?`,
    )
    .get(id) as unknown as AppointmentRecord | undefined;
}

// Public bootstrap data (no PII)
app.get('/api/clinic/bootstrap', (_req, res) => {
  try {
    const services = db
      .prepare('SELECT * FROM services WHERE is_active = 1 ORDER BY sort_order ASC, id ASC')
      .all() as unknown as ServiceItem[];
    const businessHours = db
      .prepare('SELECT * FROM business_hours ORDER BY day_of_week ASC')
      .all() as unknown as BusinessHourSession[];
    const blockedDates = db
      .prepare('SELECT * FROM blocked_dates ORDER BY blocked_date ASC')
      .all() as unknown as BlockedDateItem[];
    const gallery = db
      .prepare('SELECT * FROM gallery_images WHERE is_visible = 1 ORDER BY sort_order ASC, id ASC')
      .all() as unknown as GalleryImageItem[];
    const settings = getClinicSettings();

    res.json({ services, businessHours, blockedDates, gallery, settings });
  } catch (err) {
    console.error('Bootstrap error:', err);
    res.status(500).json({ error: 'Unable to load clinic details.' });
  }
});

// Real-time available slots for a date & service (returns availability only, no patient PII)
app.get('/api/slots', (req, res) => {
  try {
    const date = String(req.query.date || '').trim();
    const serviceId = Number(req.query.serviceId);
    const ignoreAppointmentId = req.query.ignoreAppointmentId
      ? Number(req.query.ignoreAppointmentId)
      : undefined;

    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      res.status(400).json({ error: 'Invalid date format. Expected YYYY-MM-DD.' });
      return;
    }

    const service = db
      .prepare('SELECT * FROM services WHERE id = ? AND is_active = 1')
      .get(serviceId) as unknown as ServiceItem | undefined;
    if (!service) {
      res.status(404).json({ error: 'Selected service not found.' });
      return;
    }

    const settings = getClinicSettings();
    const { todayISO, minutesNow } = getNowIST();
    if (date < todayISO) {
      res.json({ isClosed: true, closedReason: 'Cannot book appointments on past dates.', slots: [] });
      return;
    }

    const maxDate = new Date(Date.now() + 330 * 60 * 1000 + settings.max_advance_days * 86400 * 1000);
    const maxISO = `${maxDate.getUTCFullYear()}-${String(maxDate.getUTCMonth() + 1).padStart(2, '0')}-${String(maxDate.getUTCDate()).padStart(2, '0')}`;
    if (date > maxISO) {
      res.json({
        isClosed: true,
        closedReason: `Bookings are open up to ${settings.max_advance_days} days in advance.`,
        slots: [],
      });
      return;
    }

    const businessHour = getBusinessHourForDate(date);
    const blockedDates = db
      .prepare('SELECT * FROM blocked_dates WHERE blocked_date = ?')
      .all(date) as unknown as BlockedDateItem[];
    const existingAppointments = db
      .prepare(
        `SELECT id, appointment_date, start_time, end_time, status
         FROM appointments
         WHERE appointment_date = ? AND status != 'cancelled'`,
      )
      .all(date) as unknown as Pick<
      AppointmentRecord,
      'id' | 'appointment_date' | 'start_time' | 'end_time' | 'status'
    >[];

    const result = computeAvailableSlots({
      date,
      durationMinutes: service.duration_minutes,
      bufferMinutes: settings.buffer_minutes,
      slotIntervalMinutes: settings.slot_interval_minutes,
      businessHour,
      blockedDates,
      existingAppointments,
      ignoreAppointmentId,
      nowMinutesToday: date === todayISO ? minutesNow : undefined,
    });

    res.json(result);
  } catch (err) {
    console.error('Slots error:', err);
    res.status(500).json({ error: 'Unable to fetch available slots.' });
  }
});

// Create appointment (atomic transaction prevents double booking)
app.post('/api/appointments', async (req, res) => {
  const { serviceId, date, startTime, fullName, phone, email = '', notes = '' } = req.body ?? {};

  const cleanName = String(fullName || '').trim();
  const cleanEmail = String(email || '').trim();
  const cleanNotes = String(notes || '').trim().slice(0, 500);
  const cleanDate = String(date || '').trim();
  const cleanTime = String(startTime || '').trim();
  const svcId = Number(serviceId);

  if (cleanName.length < 2 || cleanName.length > 100) {
    res.status(400).json({ error: 'Please enter the patient full name.' });
    return;
  }
  const phoneCheck = validatePhone(String(phone || ''));
  if (!phoneCheck.valid) {
    res.status(400).json({ error: phoneCheck.error });
    return;
  }
  const emailCheck = validateEmailOptional(cleanEmail);
  if (!emailCheck.valid) {
    res.status(400).json({ error: emailCheck.error });
    return;
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate) || timeToMinutes(cleanTime) < 0) {
    res.status(400).json({ error: 'Please choose a valid date and time slot.' });
    return;
  }

  let transactionStarted = false;
  try {
    db.exec('BEGIN IMMEDIATE');
    transactionStarted = true;

    const service = db
      .prepare('SELECT * FROM services WHERE id = ? AND is_active = 1')
      .get(svcId) as unknown as ServiceItem | undefined;
    if (!service) {
      db.exec('ROLLBACK');
      res.status(404).json({ error: 'Selected service is no longer available.' });
      return;
    }

    const settings = getClinicSettings();
    const { todayISO, minutesNow } = getNowIST();
    if (cleanDate < todayISO) {
      db.exec('ROLLBACK');
      res.status(400).json({ error: 'Cannot book appointments in the past.' });
      return;
    }

    const businessHour = getBusinessHourForDate(cleanDate);
    const blockedDates = db
      .prepare('SELECT * FROM blocked_dates WHERE blocked_date = ?')
      .all(cleanDate) as unknown as BlockedDateItem[];
    const existingAppointments = db
      .prepare(
        `SELECT id, appointment_date, start_time, end_time, status
         FROM appointments
         WHERE appointment_date = ? AND status != 'cancelled'`,
      )
      .all(cleanDate) as unknown as Pick<
      AppointmentRecord,
      'id' | 'appointment_date' | 'start_time' | 'end_time' | 'status'
    >[];

    const slotCheck = computeAvailableSlots({
      date: cleanDate,
      durationMinutes: service.duration_minutes,
      bufferMinutes: settings.buffer_minutes,
      slotIntervalMinutes: settings.slot_interval_minutes,
      businessHour,
      blockedDates,
      existingAppointments,
      nowMinutesToday: cleanDate === todayISO ? minutesNow : undefined,
    });

    const chosenSlot = slotCheck.slots.find((s) => s.time === cleanTime && s.available);
    if (!chosenSlot) {
      db.exec('ROLLBACK');
      res.status(409).json({
        error: 'That time slot was just reserved or is outside clinic hours. Please pick another time.',
      });
      return;
    }

    // Upsert customer by normalized phone
    const existingCustomer = db
      .prepare('SELECT id FROM customers WHERE phone = ?')
      .get(phoneCheck.normalized) as { id: number } | undefined;

    let customerId: number;
    if (existingCustomer) {
      customerId = existingCustomer.id;
      db.prepare('UPDATE customers SET full_name = ?, email = COALESCE(NULLIF(?, \'\'), email) WHERE id = ?').run(
        cleanName,
        cleanEmail,
        customerId,
      );
    } else {
      const insertCust = db
        .prepare('INSERT INTO customers (full_name, phone, email) VALUES (?, ?, ?)')
        .run(cleanName, phoneCheck.normalized, cleanEmail);
      customerId = Number(insertCust.lastInsertRowid);
    }

    let bookingRef = generateBookingRef();
    while (db.prepare('SELECT 1 FROM appointments WHERE booking_ref = ?').get(bookingRef)) {
      bookingRef = generateBookingRef();
    }

    const endTime = minutesToTime(timeToMinutes(cleanTime) + service.duration_minutes);
    const initialStatus: AppointmentStatus = settings.auto_confirm ? 'confirmed' : 'pending';

    const insertAppt = db
      .prepare(
        `INSERT INTO appointments (
          booking_ref, service_id, customer_id, appointment_date, start_time, end_time, status, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(bookingRef, service.id, customerId, cleanDate, cleanTime, endTime, initialStatus, cleanNotes);

    db.exec('COMMIT');
    transactionStarted = false;

    const created = getAppointmentDetailById(Number(insertAppt.lastInsertRowid));
    await syncAppointmentToSupabase(created, 'insert');
    res.status(201).json({ appointment: created });
  } catch (err) {
    if (transactionStarted) {
      try {
        db.exec('ROLLBACK');
      } catch {
        // ignore rollback error
      }
    }
    console.error('Create appointment error:', err);
    res.status(500).json({ error: 'Unable to confirm booking right now. Please try again.' });
  }
});

// Customer lookup by booking reference + mobile number
app.post('/api/appointments/lookup', (req, res) => {
  try {
    const ref = String(req.body?.bookingRef || '').trim().toUpperCase();
    const phone = normalizePhone(String(req.body?.phone || ''));
    if (!ref || phone.length < 10) {
      res.status(400).json({ error: 'Enter both your booking reference and 10-digit mobile number.' });
      return;
    }

    const record = db
      .prepare(
        `SELECT
          a.*,
          s.name AS service_name,
          s.duration_minutes AS duration_minutes,
          s.price_inr AS price_inr,
          s.price_label AS price_label,
          c.full_name AS customer_name,
          c.phone AS customer_phone,
          c.email AS customer_email
        FROM appointments a
        JOIN services s ON s.id = a.service_id
        JOIN customers c ON c.id = a.customer_id
        WHERE UPPER(a.booking_ref) = ? AND c.phone = ?`,
      )
      .get(ref, phone) as unknown as AppointmentRecord | undefined;

    if (!record) {
      res.status(404).json({ error: 'No appointment matched that reference and mobile number.' });
      return;
    }
    res.json({ appointment: record });
  } catch (err) {
    console.error('Lookup error:', err);
    res.status(500).json({ error: 'Unable to look up appointment.' });
  }
});

// Customer reschedule (subject to clinic notice policy)
app.patch('/api/appointments/customer-reschedule', async (req, res) => {
  const ref = String(req.body?.bookingRef || '').trim().toUpperCase();
  const phone = normalizePhone(String(req.body?.phone || ''));
  const newDate = String(req.body?.newDate || '').trim();
  const newStartTime = String(req.body?.newStartTime || '').trim();

  if (!ref || phone.length < 10 || !/^\d{4}-\d{2}-\d{2}$/.test(newDate) || timeToMinutes(newStartTime) < 0) {
    res.status(400).json({ error: 'Provide booking reference, mobile number, and valid new date/time.' });
    return;
  }

  let tx = false;
  try {
    db.exec('BEGIN IMMEDIATE');
    tx = true;

    const existing = db
      .prepare(
        `SELECT a.*, s.duration_minutes
         FROM appointments a
         JOIN customers c ON c.id = a.customer_id
         JOIN services s ON s.id = a.service_id
         WHERE UPPER(a.booking_ref) = ? AND c.phone = ?`,
      )
      .get(ref, phone) as unknown as (AppointmentRecord & { duration_minutes: number }) | undefined;

    if (!existing) {
      db.exec('ROLLBACK');
      res.status(404).json({ error: 'Appointment not found.' });
      return;
    }
    if (existing.status === 'cancelled' || existing.status === 'completed') {
      db.exec('ROLLBACK');
      res.status(400).json({ error: `Cannot reschedule a ${existing.status} appointment.` });
      return;
    }

    const settings = getClinicSettings();
    const policy = canModifyAppointment(
      existing.appointment_date,
      existing.start_time,
      settings.cancellation_notice_hours,
    );
    if (!policy.allowed) {
      db.exec('ROLLBACK');
      res.status(403).json({ error: policy.reason });
      return;
    }

    const { todayISO, minutesNow } = getNowIST();
    if (newDate < todayISO) {
      db.exec('ROLLBACK');
      res.status(400).json({ error: 'Cannot reschedule to a past date.' });
      return;
    }

    const businessHour = getBusinessHourForDate(newDate);
    const blockedDates = db
      .prepare('SELECT * FROM blocked_dates WHERE blocked_date = ?')
      .all(newDate) as unknown as BlockedDateItem[];
    const existingAppointments = db
      .prepare(
        `SELECT id, appointment_date, start_time, end_time, status
         FROM appointments
         WHERE appointment_date = ? AND status != 'cancelled'`,
      )
      .all(newDate) as unknown as Pick<
      AppointmentRecord,
      'id' | 'appointment_date' | 'start_time' | 'end_time' | 'status'
    >[];

    const slotCheck = computeAvailableSlots({
      date: newDate,
      durationMinutes: existing.duration_minutes,
      bufferMinutes: settings.buffer_minutes,
      slotIntervalMinutes: settings.slot_interval_minutes,
      businessHour,
      blockedDates,
      existingAppointments,
      ignoreAppointmentId: existing.id,
      nowMinutesToday: newDate === todayISO ? minutesNow : undefined,
    });

    const targetSlot = slotCheck.slots.find((s) => s.time === newStartTime && s.available);
    if (!targetSlot) {
      db.exec('ROLLBACK');
      res.status(409).json({ error: 'Selected new slot is not available.' });
      return;
    }

    const newEndTime = minutesToTime(timeToMinutes(newStartTime) + existing.duration_minutes);
    db.prepare(
      `UPDATE appointments
       SET appointment_date = ?, start_time = ?, end_time = ?, updated_at = datetime('now')
       WHERE id = ?`,
    ).run(newDate, newStartTime, newEndTime, existing.id);

    db.exec('COMMIT');
    tx = false;

    const updated = getAppointmentDetailById(existing.id);
    await syncAppointmentToSupabase(updated, 'upsert');
    res.json({ appointment: updated });
  } catch (err) {
    if (tx) {
      try {
        db.exec('ROLLBACK');
      } catch {
        // ignore
      }
    }
    console.error('Reschedule error:', err);
    res.status(500).json({ error: 'Unable to reschedule appointment.' });
  }
});

// Customer cancel
app.patch('/api/appointments/customer-cancel', async (req, res) => {
  try {
    const ref = String(req.body?.bookingRef || '').trim().toUpperCase();
    const phone = normalizePhone(String(req.body?.phone || ''));
    if (!ref || phone.length < 10) {
      res.status(400).json({ error: 'Provide booking reference and mobile number.' });
      return;
    }

    const existing = db
      .prepare(
        `SELECT a.*
         FROM appointments a
         JOIN customers c ON c.id = a.customer_id
         WHERE UPPER(a.booking_ref) = ? AND c.phone = ?`,
      )
      .get(ref, phone) as unknown as AppointmentRecord | undefined;

    if (!existing) {
      res.status(404).json({ error: 'Appointment not found.' });
      return;
    }
    if (existing.status === 'cancelled') {
      res.json({ appointment: getAppointmentDetailById(existing.id) });
      return;
    }
    if (existing.status === 'completed') {
      res.status(400).json({ error: 'Completed appointments cannot be cancelled.' });
      return;
    }

    const settings = getClinicSettings();
    const policy = canModifyAppointment(
      existing.appointment_date,
      existing.start_time,
      settings.cancellation_notice_hours,
    );
    if (!policy.allowed) {
      res.status(403).json({ error: policy.reason });
      return;
    }

    db.prepare(`UPDATE appointments SET status = 'cancelled', updated_at = datetime('now') WHERE id = ?`).run(
      existing.id,
    );
    const updated = getAppointmentDetailById(existing.id);
    await syncAppointmentToSupabase(updated, 'upsert');
    res.json({ appointment: updated });
  } catch (err) {
    console.error('Cancel error:', err);
    res.status(500).json({ error: 'Unable to cancel appointment.' });
  }
});

// Public contact enquiry submission
app.post('/api/enquiries', async (req, res) => {
  try {
    const fullName = String(req.body?.fullName || '').trim();
    const phoneCheck = validatePhone(String(req.body?.phone || ''));
    const email = String(req.body?.email || '').trim();
    const emailCheck = validateEmailOptional(email);
    const message = String(req.body?.message || '').trim();

    if (fullName.length < 2) {
      res.status(400).json({ error: 'Please enter your name.' });
      return;
    }
    if (!phoneCheck.valid) {
      res.status(400).json({ error: phoneCheck.error });
      return;
    }
    if (!emailCheck.valid) {
      res.status(400).json({ error: emailCheck.error });
      return;
    }
    if (message.length < 5 || message.length > 1000) {
      res.status(400).json({ error: 'Please enter a brief message (5–1000 characters).' });
      return;
    }

    db.prepare('INSERT INTO enquiries (full_name, phone, email, message) VALUES (?, ?, ?, ?)').run(
      fullName,
      phoneCheck.normalized,
      email,
      message,
    );
    await syncEnquiryToSupabase({
      full_name: fullName,
      phone: phoneCheck.normalized,
      email,
      message,
    });
    res.status(201).json({ ok: true });
  } catch (err) {
    console.error('Enquiry error:', err);
    res.status(500).json({ error: 'Unable to submit enquiry.' });
  }
});

// Admin auth status
app.get('/api/admin/auth-status', (_req, res) => {
  const envPasscode = process.env.ADMIN_PASSCODE?.trim();
  const adminRow = db.prepare('SELECT id FROM admin_users LIMIT 1').get();
  const hasEnvPasscode = Boolean(envPasscode);
  const isClaimed = Boolean(adminRow);
  res.json({
    hasEnvPasscode,
    isClaimed,
    requiresClaim: !hasEnvPasscode && !isClaimed,
  });
});

// One-time admin password claim (only when ADMIN_PASSCODE env is unset and no admin exists yet)
app.post('/api/admin/claim', (req, res) => {
  const envPasscode = process.env.ADMIN_PASSCODE?.trim();
  if (envPasscode) {
    res.status(403).json({ error: 'Admin passcode is managed via server environment settings.' });
    return;
  }

  const password = String(req.body?.password || '');
  if (password.length < 6 || password.length > 128) {
    res.status(400).json({ error: 'Choose an admin password of at least 6 characters.' });
    return;
  }

  let tx = false;
  try {
    db.exec('BEGIN IMMEDIATE');
    tx = true;
    const existing = db.prepare('SELECT id FROM admin_users LIMIT 1').get();
    if (existing) {
      db.exec('ROLLBACK');
      res.status(409).json({ error: 'Admin account has already been claimed. Please sign in.' });
      return;
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const derived = crypto.scryptSync(password, salt, 64).toString('hex');
    db.prepare('INSERT INTO admin_users (username, password_hash, salt) VALUES (?, ?, ?)').run(
      'owner',
      derived,
      salt,
    );
    db.exec('COMMIT');
    tx = false;

    const token = signAdminToken('owner');
    res.status(201).json({ token });
  } catch (err) {
    if (tx) {
      try {
        db.exec('ROLLBACK');
      } catch {
        // ignore
      }
    }
    console.error('Admin claim error:', err);
    res.status(500).json({ error: 'Unable to set up admin password.' });
  }
});

// Admin login
app.post('/api/admin/login', (req, res) => {
  const password = String(req.body?.password || '');
  if (!password) {
    res.status(400).json({ error: 'Password is required.' });
    return;
  }

  const envPasscode = process.env.ADMIN_PASSCODE?.trim();
  if (envPasscode) {
    const a = Buffer.from(password);
    const b = Buffer.from(envPasscode);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      res.status(401).json({ error: 'Incorrect admin passcode.' });
      return;
    }
    res.json({ token: signAdminToken('owner') });
    return;
  }

  const adminRow = db
    .prepare('SELECT username, password_hash, salt FROM admin_users WHERE username = ?')
    .get('owner') as { username: string; password_hash: string; salt: string } | undefined;

  if (!adminRow) {
    res.status(400).json({ error: 'No admin account has been claimed yet.' });
    return;
  }

  const derived = crypto.scryptSync(password, adminRow.salt, 64);
  const stored = Buffer.from(adminRow.password_hash, 'hex');
  if (derived.length !== stored.length || !crypto.timingSafeEqual(derived, stored)) {
    res.status(401).json({ error: 'Incorrect admin password.' });
    return;
  }

  res.json({ token: signAdminToken(adminRow.username) });
});

async function reconcileSupabaseIntoLocalDb(): Promise<void> {
  const [remoteAppointments, remoteEnquiries] = await Promise.all([
    fetchAppointmentsFromSupabase(),
    fetchEnquiriesFromSupabase(),
  ]);

  if (!remoteAppointments && !remoteEnquiries) return;

  let tx = false;
  try {
    db.exec('BEGIN IMMEDIATE');
    tx = true;

    if (remoteAppointments && remoteAppointments.length > 0) {
      const fallbackSvc = db
        .prepare('SELECT id FROM services ORDER BY is_active DESC, sort_order ASC, id ASC LIMIT 1')
        .get() as { id: number } | undefined;

      for (const row of remoteAppointments) {
        const cleanRef = String(row.booking_ref || '').trim().toUpperCase();
        const cleanDate = String(row.appointment_date || '').slice(0, 10);
        const cleanStart = String(row.start_time || '').slice(0, 5);
        const cleanEnd = String(row.end_time || '').slice(0, 5);
        const status: AppointmentStatus = ['pending', 'confirmed', 'completed', 'cancelled'].includes(
          String(row.status),
        )
          ? (row.status as AppointmentStatus)
          : 'confirmed';
        if (!cleanRef || !/^\d{4}-\d{2}-\d{2}$/.test(cleanDate) || timeToMinutes(cleanStart) < 0) {
          continue;
        }

        const phoneNorm = normalizePhone(String(row.customer_phone || '')) || String(row.customer_phone || '').trim();
        if (!phoneNorm) continue;

        const cleanName = String(row.customer_name || 'Patient').trim() || 'Patient';
        const cleanEmail = String(row.customer_email || '').trim();
        const cleanNotes = String(row.notes || '').trim().slice(0, 500);

        let cust = db.prepare('SELECT id FROM customers WHERE phone = ?').get(phoneNorm) as
          | { id: number }
          | undefined;
        if (!cust) {
          const insCust = db
            .prepare('INSERT INTO customers (full_name, phone, email) VALUES (?, ?, ?)')
            .run(cleanName, phoneNorm, cleanEmail);
          cust = { id: Number(insCust.lastInsertRowid) };
        }

        const svcById = db.prepare('SELECT id, duration_minutes FROM services WHERE id = ?').get(row.service_id) as
          | { id: number; duration_minutes: number }
          | undefined;
        const svcByName = !svcById
          ? (db
              .prepare('SELECT id, duration_minutes FROM services WHERE LOWER(name) = LOWER(?) LIMIT 1')
              .get(String(row.service_name || '')) as { id: number; duration_minutes: number } | undefined)
          : undefined;
        const resolvedSvcId = svcById?.id || svcByName?.id || fallbackSvc?.id;
        if (!resolvedSvcId) continue;

        const computedEnd =
          timeToMinutes(cleanEnd) >= 0
            ? cleanEnd
            : minutesToTime(timeToMinutes(cleanStart) + (svcById?.duration_minutes || row.duration_minutes || 20));

        const localExisting = db
          .prepare('SELECT id, updated_at FROM appointments WHERE booking_ref = ?')
          .get(cleanRef) as { id: number; updated_at: string } | undefined;

        if (!localExisting) {
          db.prepare(
            `INSERT INTO appointments (
              booking_ref, service_id, customer_id, appointment_date, start_time, end_time, status, notes, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, COALESCE(?, datetime('now')), COALESCE(?, datetime('now')))`,
          ).run(
            cleanRef,
            resolvedSvcId,
            cust.id,
            cleanDate,
            cleanStart,
            computedEnd,
            status,
            cleanNotes,
            row.created_at || null,
            row.updated_at || null,
          );
        } else if (row.updated_at && new Date(row.updated_at).getTime() > new Date(localExisting.updated_at).getTime()) {
          db.prepare(
            `UPDATE appointments
             SET service_id = ?, customer_id = ?, appointment_date = ?, start_time = ?, end_time = ?, status = ?, notes = ?, updated_at = ?
             WHERE id = ?`,
          ).run(
            resolvedSvcId,
            cust.id,
            cleanDate,
            cleanStart,
            computedEnd,
            status,
            cleanNotes,
            row.updated_at,
            localExisting.id,
          );
        }
      }
    }

    if (remoteEnquiries && remoteEnquiries.length > 0) {
      for (const enq of remoteEnquiries) {
        const name = String(enq.full_name || '').trim();
        const phone = normalizePhone(String(enq.phone || '')) || String(enq.phone || '').trim();
        const message = String(enq.message || '').trim();
        if (!name || !phone || !message) continue;
        const exists = db
          .prepare('SELECT id FROM enquiries WHERE phone = ? AND message = ? LIMIT 1')
          .get(phone, message);
        if (!exists) {
          db.prepare(
            `INSERT INTO enquiries (full_name, phone, email, message, status) VALUES (?, ?, ?, ?, ?)`,
          ).run(
            name,
            phone,
            String(enq.email || '').trim(),
            message,
            enq.status === 'replied' ? 'replied' : 'new',
          );
        }
      }
    }

    db.exec('COMMIT');
    tx = false;
  } catch (err) {
    if (tx) {
      try {
        db.exec('ROLLBACK');
      } catch {
        // ignore
      }
    }
    console.error('Supabase reconciliation error:', err);
  }
}

// Admin dashboard state
app.get('/api/admin/dashboard', requireAdminAuth, async (_req, res) => {
  try {
    await reconcileSupabaseIntoLocalDb();
    const appointments = db
      .prepare(
        `SELECT
          a.*,
          s.name AS service_name,
          s.duration_minutes AS duration_minutes,
          s.price_inr AS price_inr,
          s.price_label AS price_label,
          c.full_name AS customer_name,
          c.phone AS customer_phone,
          c.email AS customer_email
        FROM appointments a
        JOIN services s ON s.id = a.service_id
        JOIN customers c ON c.id = a.customer_id
        ORDER BY a.appointment_date DESC, a.start_time DESC`,
      )
      .all() as unknown as AppointmentRecord[];

    const customers = db
      .prepare(
        `SELECT
          c.*,
          COUNT(CASE WHEN a.status != 'cancelled' THEN 1 END) AS total_visits,
          MAX(CASE WHEN a.status != 'cancelled' THEN a.appointment_date END) AS last_visit_date
        FROM customers c
        LEFT JOIN appointments a ON a.customer_id = c.id
        GROUP BY c.id
        ORDER BY c.created_at DESC`,
      )
      .all();

    const services = db.prepare('SELECT * FROM services ORDER BY sort_order ASC, id ASC').all();
    const businessHours = db.prepare('SELECT * FROM business_hours ORDER BY day_of_week ASC').all();
    const blockedDates = db.prepare('SELECT * FROM blocked_dates ORDER BY blocked_date ASC').all();
    const gallery = db.prepare('SELECT * FROM gallery_images ORDER BY sort_order ASC, id ASC').all();
    const enquiries = db.prepare('SELECT * FROM enquiries ORDER BY created_at DESC').all();
    const settings = getClinicSettings();

    const { todayISO } = getNowIST();
    const analytics = {
      totalAppointments: appointments.length,
      todayCount: appointments.filter(
        (a) => a.appointment_date === todayISO && a.status !== 'cancelled',
      ).length,
      upcomingCount: appointments.filter(
        (a) => a.appointment_date >= todayISO && (a.status === 'pending' || a.status === 'confirmed'),
      ).length,
      pendingCount: appointments.filter((a) => a.status === 'pending').length,
      confirmedCount: appointments.filter((a) => a.status === 'confirmed').length,
      completedCount: appointments.filter((a) => a.status === 'completed').length,
      cancelledCount: appointments.filter((a) => a.status === 'cancelled').length,
      totalCustomers: customers.length,
    };

    res.json({
      appointments,
      customers,
      services,
      businessHours,
      blockedDates,
      gallery,
      enquiries,
      settings,
      analytics,
    });
  } catch (err) {
    console.error('Admin dashboard error:', err);
    res.status(500).json({ error: 'Unable to load dashboard data.' });
  }
});

// Admin: edit appointment details, status, service, customer, or reschedule
app.patch('/api/admin/appointments/:id', requireAdminAuth, async (req, res) => {
  const id = Number(req.params.id);
  const {
    status,
    serviceId,
    appointmentDate,
    startTime,
    customerName,
    customerPhone,
    customerEmail,
    notes,
  } = req.body ?? {};

  let tx = false;
  try {
    db.exec('BEGIN IMMEDIATE');
    tx = true;

    const existing = db
      .prepare(
        `SELECT a.*, s.duration_minutes, c.full_name AS customer_name, c.phone AS customer_phone, c.email AS customer_email
         FROM appointments a
         JOIN services s ON s.id = a.service_id
         JOIN customers c ON c.id = a.customer_id
         WHERE a.id = ?`,
      )
      .get(id) as unknown as (AppointmentRecord & { duration_minutes: number }) | undefined;

    if (!existing) {
      db.exec('ROLLBACK');
      res.status(404).json({ error: 'Appointment not found.' });
      return;
    }

    const nextServiceId = serviceId !== undefined ? Number(serviceId) : existing.service_id;
    const targetService = db
      .prepare('SELECT * FROM services WHERE id = ?')
      .get(nextServiceId) as unknown as ServiceItem | undefined;
    if (!targetService) {
      db.exec('ROLLBACK');
      res.status(404).json({ error: 'Selected service not found.' });
      return;
    }

    const nextDate = appointmentDate ? String(appointmentDate).trim() : existing.appointment_date;
    const nextStart = startTime ? String(startTime).trim() : existing.start_time;
    const nextStatus: AppointmentStatus = status
      ? (String(status) as AppointmentStatus)
      : existing.status;
    const nextNotes = notes !== undefined ? String(notes).trim().slice(0, 500) : existing.notes;

    if (!['pending', 'confirmed', 'completed', 'cancelled'].includes(nextStatus)) {
      db.exec('ROLLBACK');
      res.status(400).json({ error: 'Invalid appointment status.' });
      return;
    }

    let nextCustomerId = existing.customer_id;
    const nextCustName =
      customerName !== undefined ? String(customerName).trim() : existing.customer_name;
    const nextCustEmail =
      customerEmail !== undefined ? String(customerEmail).trim() : existing.customer_email;
    const rawPhone = customerPhone !== undefined ? String(customerPhone) : existing.customer_phone;

    if (nextCustName.length < 2 || nextCustName.length > 100) {
      db.exec('ROLLBACK');
      res.status(400).json({ error: 'Patient full name must be at least 2 characters.' });
      return;
    }
    const phoneCheck = validatePhone(rawPhone);
    if (!phoneCheck.valid) {
      db.exec('ROLLBACK');
      res.status(400).json({ error: phoneCheck.error });
      return;
    }
    const emailCheck = validateEmailOptional(nextCustEmail);
    if (!emailCheck.valid) {
      db.exec('ROLLBACK');
      res.status(400).json({ error: emailCheck.error });
      return;
    }

    if (
      customerName !== undefined ||
      customerPhone !== undefined ||
      customerEmail !== undefined
    ) {
      const matchedCust = db
        .prepare('SELECT id FROM customers WHERE phone = ?')
        .get(phoneCheck.normalized) as { id: number } | undefined;

      if (matchedCust) {
        nextCustomerId = matchedCust.id;
        db.prepare('UPDATE customers SET full_name = ?, email = ? WHERE id = ?').run(
          nextCustName,
          nextCustEmail,
          nextCustomerId,
        );
      } else {
        const insCust = db
          .prepare('INSERT INTO customers (full_name, phone, email) VALUES (?, ?, ?)')
          .run(nextCustName, phoneCheck.normalized, nextCustEmail);
        nextCustomerId = Number(insCust.lastInsertRowid);
      }
    }

    let nextEnd = existing.end_time;
    const reactivatingCancelled = existing.status === 'cancelled' && nextStatus !== 'cancelled';
    const scheduleChanged =
      nextDate !== existing.appointment_date ||
      nextStart !== existing.start_time ||
      nextServiceId !== existing.service_id;

    if (scheduleChanged || reactivatingCancelled) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(nextDate) || timeToMinutes(nextStart) < 0) {
        db.exec('ROLLBACK');
        res.status(400).json({ error: 'Invalid date or start time.' });
        return;
      }

      if (nextStatus !== 'cancelled') {
        const settings = getClinicSettings();
        const businessHour = getBusinessHourForDate(nextDate);
        const blockedDates = db
          .prepare('SELECT * FROM blocked_dates WHERE blocked_date = ?')
          .all(nextDate) as unknown as BlockedDateItem[];
        const otherBookings = db
          .prepare(
            `SELECT id, appointment_date, start_time, end_time, status
             FROM appointments
             WHERE appointment_date = ? AND status != 'cancelled' AND id != ?`,
          )
          .all(nextDate, id) as unknown as Pick<
          AppointmentRecord,
          'id' | 'appointment_date' | 'start_time' | 'end_time' | 'status'
        >[];

        const slotCheck = computeAvailableSlots({
          date: nextDate,
          durationMinutes: targetService.duration_minutes,
          bufferMinutes: settings.buffer_minutes,
          slotIntervalMinutes: settings.slot_interval_minutes,
          businessHour,
          blockedDates,
          existingAppointments: otherBookings,
        });
        if (!slotCheck.slots.some((s) => s.time === nextStart && s.available)) {
          db.exec('ROLLBACK');
          res.status(409).json({ error: 'Target date/time overlaps another booking or closed hours.' });
          return;
        }
      }
      nextEnd = minutesToTime(timeToMinutes(nextStart) + targetService.duration_minutes);
    }

    db.prepare(
      `UPDATE appointments
       SET service_id = ?, customer_id = ?, status = ?, appointment_date = ?, start_time = ?, end_time = ?, notes = ?, updated_at = datetime('now')
       WHERE id = ?`,
    ).run(nextServiceId, nextCustomerId, nextStatus, nextDate, nextStart, nextEnd, nextNotes, id);

    db.exec('COMMIT');
    tx = false;
    const updated = getAppointmentDetailById(id);
    await syncAppointmentToSupabase(updated, 'upsert');
    res.json({ appointment: updated });
  } catch (err) {
    if (tx) {
      try {
        db.exec('ROLLBACK');
      } catch {
        // ignore
      }
    }
    console.error('Admin appointment update error:', err);
    res.status(500).json({ error: 'Unable to update appointment.' });
  }
});

// Admin: delete appointment
app.delete('/api/admin/appointments/:id', requireAdminAuth, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const existing = db
      .prepare('SELECT id, booking_ref FROM appointments WHERE id = ?')
      .get(id) as { id: number; booking_ref: string } | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Appointment not found.' });
      return;
    }

    db.prepare('DELETE FROM appointments WHERE id = ?').run(id);
    await deleteAppointmentFromSupabase(existing.booking_ref);
    res.json({ deleted: true });
  } catch (err) {
    console.error('Delete appointment error:', err);
    res.status(500).json({ error: 'Unable to delete appointment.' });
  }
});

// Admin: Services CRUD
app.post('/api/admin/services', requireAdminAuth, (req, res) => {
  try {
    const name = String(req.body?.name || '').trim();
    const description = String(req.body?.description || '').trim();
    const durationMinutes = Number(req.body?.duration_minutes || 20);
    const priceInr =
      req.body?.price_inr === null || req.body?.price_inr === '' || req.body?.price_inr === undefined
        ? null
        : Number(req.body.price_inr);
    const priceLabel =
      String(req.body?.price_label || '').trim() ||
      (priceInr !== null && Number.isFinite(priceInr) ? `₹${priceInr}` : 'Consultation fee at clinic');
    const imageUrl = String(req.body?.image_url || '/src/assets/images/service_general_consultation_1797569023708.jpg').trim();

    if (name.length < 2 || description.length < 5) {
      res.status(400).json({ error: 'Service name and description are required.' });
      return;
    }
    if (!isSafeHttpOrAssetUrl(imageUrl)) {
      res.status(400).json({ error: 'Provide a valid image URL.' });
      return;
    }

    const slug = `${name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '')}-${Date.now().toString(36)}`;
    const maxSort = db.prepare('SELECT COALESCE(MAX(sort_order), 0) AS m FROM services').get() as { m: number };
    const result = db
      .prepare(
        `INSERT INTO services (slug, name, description, duration_minutes, price_inr, price_label, image_url, sort_order, is_active)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`,
      )
      .run(
        slug,
        name,
        description,
        Math.max(10, Math.min(180, durationMinutes)),
        priceInr !== null && Number.isFinite(priceInr) ? Math.max(0, Math.round(priceInr)) : null,
        priceLabel,
        imageUrl,
        maxSort.m + 1,
      );

    const created = db.prepare('SELECT * FROM services WHERE id = ?').get(Number(result.lastInsertRowid));
    res.status(201).json({ service: created });
  } catch (err) {
    console.error('Create service error:', err);
    res.status(500).json({ error: 'Unable to create service.' });
  }
});

app.patch('/api/admin/services/:id', requireAdminAuth, (req, res) => {
  try {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM services WHERE id = ?').get(id) as unknown as ServiceItem | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Service not found.' });
      return;
    }

    const name = req.body?.name !== undefined ? String(req.body.name).trim() : existing.name;
    const description =
      req.body?.description !== undefined ? String(req.body.description).trim() : existing.description;
    const durationMinutes =
      req.body?.duration_minutes !== undefined
        ? Math.max(10, Math.min(180, Number(req.body.duration_minutes)))
        : existing.duration_minutes;
    const priceInr =
      req.body?.price_inr === undefined
        ? existing.price_inr
        : req.body.price_inr === null || req.body.price_inr === ''
          ? null
          : Math.max(0, Math.round(Number(req.body.price_inr)));
    const priceLabel =
      req.body?.price_label !== undefined
        ? String(req.body.price_label).trim() ||
          (priceInr !== null ? `₹${priceInr}` : 'Consultation fee at clinic')
        : priceInr !== null
          ? `₹${priceInr}`
          : 'Consultation fee at clinic';
    const isActive = req.body?.is_active !== undefined ? (req.body.is_active ? 1 : 0) : existing.is_active;
    const imageUrl = req.body?.image_url !== undefined ? String(req.body.image_url).trim() : existing.image_url;

    if (!isSafeHttpOrAssetUrl(imageUrl)) {
      res.status(400).json({ error: 'Invalid image URL.' });
      return;
    }

    db.prepare(
      `UPDATE services
       SET name = ?, description = ?, duration_minutes = ?, price_inr = ?, price_label = ?, image_url = ?, is_active = ?
       WHERE id = ?`,
    ).run(name, description, durationMinutes, priceInr, priceLabel, imageUrl, isActive, id);

    res.json({ service: db.prepare('SELECT * FROM services WHERE id = ?').get(id) });
  } catch (err) {
    console.error('Update service error:', err);
    res.status(500).json({ error: 'Unable to update service.' });
  }
});

app.delete('/api/admin/services/:id', requireAdminAuth, (req, res) => {
  try {
    const id = Number(req.params.id);
    const linked = db.prepare('SELECT COUNT(*) AS count FROM appointments WHERE service_id = ?').get(id) as {
      count: number;
    };
    if (linked.count > 0) {
      db.prepare('UPDATE services SET is_active = 0 WHERE id = ?').run(id);
      res.json({ archived: true });
      return;
    }
    db.prepare('DELETE FROM services WHERE id = ?').run(id);
    res.json({ deleted: true });
  } catch (err) {
    console.error('Delete service error:', err);
    res.status(500).json({ error: 'Unable to remove service.' });
  }
});

// Admin: Business hours
app.put('/api/admin/business-hours', requireAdminAuth, (req, res) => {
  try {
    const hours = Array.isArray(req.body?.hours) ? (req.body.hours as BusinessHourSession[]) : [];
    if (hours.length !== 7) {
      res.status(400).json({ error: 'All 7 days of weekly hours are required.' });
      return;
    }
    const stmt = db.prepare(
      `UPDATE business_hours
       SET is_open = ?, morning_start = ?, morning_end = ?, evening_enabled = ?, evening_start = ?, evening_end = ?
       WHERE day_of_week = ?`,
    );
    for (const h of hours) {
      stmt.run(
        h.is_open ? 1 : 0,
        h.morning_start,
        h.morning_end,
        h.evening_enabled ? 1 : 0,
        h.evening_start,
        h.evening_end,
        h.day_of_week,
      );
    }
    res.json({ businessHours: db.prepare('SELECT * FROM business_hours ORDER BY day_of_week ASC').all() });
  } catch (err) {
    console.error('Update hours error:', err);
    res.status(500).json({ error: 'Unable to update business hours.' });
  }
});

// Admin: Blocked dates
app.post('/api/admin/blocked-dates', requireAdminAuth, (req, res) => {
  try {
    const blockedDate = String(req.body?.blocked_date || '').trim();
    const startTime = req.body?.start_time ? String(req.body.start_time).trim() : null;
    const endTime = req.body?.end_time ? String(req.body.end_time).trim() : null;
    const reason = String(req.body?.reason || 'Clinic Closed').trim().slice(0, 120);

    if (!/^\d{4}-\d{2}-\d{2}$/.test(blockedDate)) {
      res.status(400).json({ error: 'Valid date (YYYY-MM-DD) is required.' });
      return;
    }
    if ((startTime && !endTime) || (!startTime && endTime)) {
      res.status(400).json({ error: 'Provide both start and end time for partial slot blocks.' });
      return;
    }

    const result = db
      .prepare('INSERT INTO blocked_dates (blocked_date, start_time, end_time, reason) VALUES (?, ?, ?, ?)')
      .run(blockedDate, startTime, endTime, reason || 'Clinic Closed');
    res.status(201).json({
      blockedDate: db.prepare('SELECT * FROM blocked_dates WHERE id = ?').get(Number(result.lastInsertRowid)),
    });
  } catch (err) {
    console.error('Blocked date error:', err);
    res.status(500).json({ error: 'Unable to block date.' });
  }
});

app.delete('/api/admin/blocked-dates/:id', requireAdminAuth, (req, res) => {
  try {
    db.prepare('DELETE FROM blocked_dates WHERE id = ?').run(Number(req.params.id));
    res.json({ deleted: true });
  } catch (err) {
    console.error('Delete blocked date error:', err);
    res.status(500).json({ error: 'Unable to remove blocked date.' });
  }
});

// Admin: Gallery
app.post('/api/admin/gallery', requireAdminAuth, (req, res) => {
  try {
    const title = String(req.body?.title || '').trim();
    const caption = String(req.body?.caption || '').trim();
    const imageUrl = String(req.body?.image_url || '').trim();
    const category = String(req.body?.category || 'Clinic').trim();

    if (!title || !isSafeHttpOrAssetUrl(imageUrl)) {
      res.status(400).json({ error: 'Valid title and safe image URL are required.' });
      return;
    }
    const maxSort = db.prepare('SELECT COALESCE(MAX(sort_order), 0) AS m FROM gallery_images').get() as {
      m: number;
    };
    const result = db
      .prepare(
        `INSERT INTO gallery_images (title, caption, image_url, category, sort_order, is_visible)
         VALUES (?, ?, ?, ?, ?, 1)`,
      )
      .run(title, caption, imageUrl, category, maxSort.m + 1);
    res.status(201).json({
      image: db.prepare('SELECT * FROM gallery_images WHERE id = ?').get(Number(result.lastInsertRowid)),
    });
  } catch (err) {
    console.error('Add gallery error:', err);
    res.status(500).json({ error: 'Unable to add gallery image.' });
  }
});

app.patch('/api/admin/gallery/:id', requireAdminAuth, (req, res) => {
  try {
    const id = Number(req.params.id);
    const existing = db
      .prepare('SELECT * FROM gallery_images WHERE id = ?')
      .get(id) as unknown as GalleryImageItem | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Gallery item not found.' });
      return;
    }
    const isVisible = req.body?.is_visible !== undefined ? (req.body.is_visible ? 1 : 0) : existing.is_visible;
    const title = req.body?.title !== undefined ? String(req.body.title).trim() : existing.title;
    const caption = req.body?.caption !== undefined ? String(req.body.caption).trim() : existing.caption;
    db.prepare('UPDATE gallery_images SET title = ?, caption = ?, is_visible = ? WHERE id = ?').run(
      title,
      caption,
      isVisible,
      id,
    );
    res.json({ image: db.prepare('SELECT * FROM gallery_images WHERE id = ?').get(id) });
  } catch (err) {
    console.error('Update gallery error:', err);
    res.status(500).json({ error: 'Unable to update gallery item.' });
  }
});

app.delete('/api/admin/gallery/:id', requireAdminAuth, (req, res) => {
  try {
    db.prepare('DELETE FROM gallery_images WHERE id = ?').run(Number(req.params.id));
    res.json({ deleted: true });
  } catch (err) {
    console.error('Delete gallery error:', err);
    res.status(500).json({ error: 'Unable to delete gallery image.' });
  }
});

// Admin: Clinic booking settings & enquiries
app.patch('/api/admin/settings', requireAdminAuth, (req, res) => {
  try {
    const current = getClinicSettings();
    const bufferMinutes =
      req.body?.buffer_minutes !== undefined
        ? Math.max(0, Math.min(60, Number(req.body.buffer_minutes)))
        : current.buffer_minutes;
    const slotIntervalMinutes =
      req.body?.slot_interval_minutes !== undefined
        ? Math.max(10, Math.min(60, Number(req.body.slot_interval_minutes)))
        : current.slot_interval_minutes;
    const cancellationNoticeHours =
      req.body?.cancellation_notice_hours !== undefined
        ? Math.max(0, Math.min(72, Number(req.body.cancellation_notice_hours)))
        : current.cancellation_notice_hours;
    const maxAdvanceDays =
      req.body?.max_advance_days !== undefined
        ? Math.max(1, Math.min(90, Number(req.body.max_advance_days)))
        : current.max_advance_days;
    const autoConfirm =
      req.body?.auto_confirm !== undefined ? (req.body.auto_confirm ? 1 : 0) : current.auto_confirm;

    db.prepare(
      `UPDATE clinic_settings
       SET buffer_minutes = ?, slot_interval_minutes = ?, cancellation_notice_hours = ?,
           max_advance_days = ?, auto_confirm = ?
       WHERE id = 1`,
    ).run(bufferMinutes, slotIntervalMinutes, cancellationNoticeHours, maxAdvanceDays, autoConfirm);

    res.json({ settings: getClinicSettings() });
  } catch (err) {
    console.error('Update settings error:', err);
    res.status(500).json({ error: 'Unable to update clinic settings.' });
  }
});

app.patch('/api/admin/enquiries/:id', requireAdminAuth, (req, res) => {
  try {
    const status = req.body?.status === 'replied' ? 'replied' : 'new';
    db.prepare('UPDATE enquiries SET status = ? WHERE id = ?').run(status, Number(req.params.id));
    res.json({ ok: true });
  } catch (err) {
    console.error('Update enquiry error:', err);
    res.status(500).json({ error: 'Unable to update enquiry.' });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`Shree Ananth Clinic server running on http://0.0.0.0:${port}`);
  });
}

startServer();
