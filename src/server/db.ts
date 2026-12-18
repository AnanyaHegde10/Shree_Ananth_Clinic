import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { CLINIC_PROFILE } from '../data/clinicProfile.ts';

const dataDir = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'clinic.db');
export const db = new DatabaseSync(dbPath);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
  PRAGMA busy_timeout = 5000;

  CREATE TABLE IF NOT EXISTS admin_users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    salt TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS services (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    slug TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    description TEXT NOT NULL,
    duration_minutes INTEGER NOT NULL DEFAULT 30,
    price_inr INTEGER,
    price_label TEXT NOT NULL DEFAULT 'Fee at clinic',
    image_url TEXT NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0,
    is_active INTEGER NOT NULL DEFAULT 1
  );

  CREATE TABLE IF NOT EXISTS customers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    full_name TEXT NOT NULL,
    phone TEXT NOT NULL UNIQUE,
    email TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS appointments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    booking_ref TEXT NOT NULL UNIQUE,
    service_id INTEGER NOT NULL REFERENCES services(id),
    customer_id INTEGER NOT NULL REFERENCES customers(id),
    appointment_date TEXT NOT NULL,
    start_time TEXT NOT NULL,
    end_time TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'confirmed' CHECK (status IN ('pending', 'confirmed', 'completed', 'cancelled')),
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE INDEX IF NOT EXISTS idx_appointments_date_status ON appointments(appointment_date, status);
  CREATE INDEX IF NOT EXISTS idx_appointments_ref ON appointments(booking_ref);

  CREATE TABLE IF NOT EXISTS business_hours (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    day_of_week INTEGER NOT NULL UNIQUE CHECK (day_of_week BETWEEN 0 AND 6),
    day_name TEXT NOT NULL,
    is_open INTEGER NOT NULL DEFAULT 1,
    morning_start TEXT NOT NULL DEFAULT '10:00',
    morning_end TEXT NOT NULL DEFAULT '13:30',
    evening_enabled INTEGER NOT NULL DEFAULT 1,
    evening_start TEXT NOT NULL DEFAULT '17:00',
    evening_end TEXT NOT NULL DEFAULT '21:00'
  );

  CREATE TABLE IF NOT EXISTS blocked_dates (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    blocked_date TEXT NOT NULL,
    start_time TEXT,
    end_time TEXT,
    reason TEXT NOT NULL DEFAULT 'Clinic Closed'
  );

  CREATE TABLE IF NOT EXISTS gallery_images (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    caption TEXT NOT NULL,
    image_url TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'Clinic',
    sort_order INTEGER NOT NULL DEFAULT 0,
    is_visible INTEGER NOT NULL DEFAULT 1
  );

  CREATE TABLE IF NOT EXISTS clinic_settings (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    buffer_minutes INTEGER NOT NULL DEFAULT 5,
    slot_interval_minutes INTEGER NOT NULL DEFAULT 15,
    cancellation_notice_hours INTEGER NOT NULL DEFAULT 2,
    max_advance_days INTEGER NOT NULL DEFAULT 30,
    auto_confirm INTEGER NOT NULL DEFAULT 1,
    clinic_phone TEXT NOT NULL DEFAULT '+91 89715 98415',
    whatsapp_number TEXT NOT NULL DEFAULT '918971598415'
  );

  CREATE TABLE IF NOT EXISTS enquiries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    full_name TEXT NOT NULL,
    phone TEXT NOT NULL,
    email TEXT NOT NULL DEFAULT '',
    message TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'replied')),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
`);

export function seedInitialData(): void {
  const settingsCount = db.prepare('SELECT COUNT(*) AS count FROM clinic_settings').get() as {
    count: number;
  };
  if (settingsCount.count === 0) {
    db.prepare(
      `INSERT INTO clinic_settings (
        id, buffer_minutes, slot_interval_minutes, cancellation_notice_hours,
        max_advance_days, auto_confirm, clinic_phone, whatsapp_number
      ) VALUES (1, 5, 15, 2, 30, 1, ?, ?)`,
    ).run(CLINIC_PROFILE.contact.phoneDisplay, CLINIC_PROFILE.contact.whatsappDigits);
  }

  const hoursCount = db.prepare('SELECT COUNT(*) AS count FROM business_hours').get() as {
    count: number;
  };
  if (hoursCount.count === 0) {
    const days = [
      { day: 0, name: 'Sunday', isOpen: 1, mStart: '10:00', mEnd: '13:30', eEnabled: 0, eStart: '17:00', eEnd: '21:00' },
      { day: 1, name: 'Monday', isOpen: 1, mStart: '10:00', mEnd: '13:30', eEnabled: 1, eStart: '17:00', eEnd: '21:00' },
      { day: 2, name: 'Tuesday', isOpen: 1, mStart: '10:00', mEnd: '13:30', eEnabled: 1, eStart: '17:00', eEnd: '21:00' },
      { day: 3, name: 'Wednesday', isOpen: 1, mStart: '10:00', mEnd: '13:30', eEnabled: 1, eStart: '17:00', eEnd: '21:00' },
      { day: 4, name: 'Thursday', isOpen: 1, mStart: '10:00', mEnd: '13:30', eEnabled: 1, eStart: '17:00', eEnd: '21:00' },
      { day: 5, name: 'Friday', isOpen: 1, mStart: '10:00', mEnd: '13:30', eEnabled: 1, eStart: '17:00', eEnd: '21:00' },
      { day: 6, name: 'Saturday', isOpen: 1, mStart: '10:00', mEnd: '13:30', eEnabled: 1, eStart: '17:00', eEnd: '21:00' },
    ];
    const stmt = db.prepare(
      `INSERT INTO business_hours (
        day_of_week, day_name, is_open, morning_start, morning_end,
        evening_enabled, evening_start, evening_end
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const d of days) {
      stmt.run(d.day, d.name, d.isOpen, d.mStart, d.mEnd, d.eEnabled, d.eStart, d.eEnd);
    }
  }

  const servicesCount = db.prepare('SELECT COUNT(*) AS count FROM services').get() as {
    count: number;
  };
  if (servicesCount.count === 0) {
    const verifiedServices = [
      {
        slug: 'general-health-consultation',
        name: 'General Health & Wellness Consultation',
        description:
          'Comprehensive primary medical evaluation by Dr. N Rajesh Acharya (BAMS), combining clinical examination with individualized health guidance.',
        duration: 20,
        priceInr: null,
        priceLabel: 'Consultation fee at clinic',
        imageUrl: CLINIC_PROFILE.images.generalConsultation,
        sortOrder: 1,
      },
      {
        slug: 'fever-acute-illness-care',
        name: 'Fever & Seasonal Illness Treatment',
        description:
          'Prompt clinical assessment and supportive care for seasonal fevers, viral symptoms, respiratory discomfort, and acute everyday illnesses.',
        duration: 20,
        priceInr: null,
        priceLabel: 'Consultation fee at clinic',
        imageUrl: CLINIC_PROFILE.images.hero,
        sortOrder: 2,
      },
      {
        slug: 'traditional-ayurvedic-consultation',
        name: 'Traditional Ayurvedic Consultation',
        description:
          'Classical Ayurvedic consultation rooted in 30+ years of experience, covering digestive balance, lifestyle regimens, and herbal formulations.',
        duration: 30,
        priceInr: null,
        priceLabel: 'Consultation fee at clinic',
        imageUrl: CLINIC_PROFILE.images.ayurvedicCare,
        sortOrder: 3,
      },
      {
        slug: 'preventive-family-care',
        name: 'General Illness & Family Primary Care',
        description:
          'Accessible neighborhood care for ongoing family wellness, immunity support, fatigue management, and follow-up clinical reviews.',
        duration: 20,
        priceInr: null,
        priceLabel: 'Consultation fee at clinic',
        imageUrl: CLINIC_PROFILE.images.about,
        sortOrder: 4,
      },
    ];
    const stmt = db.prepare(
      `INSERT INTO services (
        slug, name, description, duration_minutes, price_inr, price_label, image_url, sort_order, is_active
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`,
    );
    for (const s of verifiedServices) {
      stmt.run(s.slug, s.name, s.description, s.duration, s.priceInr, s.priceLabel, s.imageUrl, s.sortOrder);
    }
  }

  const galleryCount = db.prepare('SELECT COUNT(*) AS count FROM gallery_images').get() as {
    count: number;
  };
  if (galleryCount.count === 0) {
    const photos = [
      {
        title: 'Consultation Suite',
        caption: 'Daylit consultation space at Shree Ananth Clinic in Ananth Nagar Phase 2.',
        imageUrl: CLINIC_PROFILE.images.hero,
        category: 'Clinic Interior',
        sortOrder: 1,
      },
      {
        title: 'Ayurvedic Apothecary & Case Desk',
        caption: 'Classical Ayurvedic formulations paired with structured clinical diagnostics.',
        imageUrl: CLINIC_PROFILE.images.about,
        category: 'Apothecary',
        sortOrder: 2,
      },
      {
        title: 'Primary Care Examination',
        caption: 'Calm, attentive consultations for general health and seasonal illnesses.',
        imageUrl: CLINIC_PROFILE.images.generalConsultation,
        category: 'Consultation',
        sortOrder: 3,
      },
      {
        title: 'Botanical Preparations',
        caption: 'Traditional herbal ingredients including tulsi and turmeric preparations.',
        imageUrl: CLINIC_PROFILE.images.ayurvedicCare,
        category: 'Ayurveda',
        sortOrder: 4,
      },
      {
        title: 'Patient Waiting Lounge',
        caption: 'Quiet, welcoming reception seating designed for relaxed patient visits.',
        imageUrl: CLINIC_PROFILE.images.lounge,
        category: 'Reception',
        sortOrder: 5,
      },
    ];
    const stmt = db.prepare(
      `INSERT INTO gallery_images (title, caption, image_url, category, sort_order, is_visible)
       VALUES (?, ?, ?, ?, ?, 1)`,
    );
    for (const g of photos) {
      stmt.run(g.title, g.caption, g.imageUrl, g.category, g.sortOrder);
    }
  }
}

seedInitialData();
