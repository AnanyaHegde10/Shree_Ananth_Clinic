export type AppointmentStatus = 'pending' | 'confirmed' | 'completed' | 'cancelled';

export interface ServiceItem {
  id: number;
  slug: string;
  name: string;
  description: string;
  duration_minutes: number;
  price_inr: number | null;
  price_label: string;
  image_url: string;
  sort_order: number;
  is_active: number;
}

export interface BusinessHourSession {
  id: number;
  day_of_week: number; // 0 = Sunday ... 6 = Saturday
  day_name: string;
  is_open: number;
  morning_start: string; // HH:mm
  morning_end: string;   // HH:mm
  evening_enabled: number;
  evening_start: string; // HH:mm
  evening_end: string;   // HH:mm
}

export interface BlockedDateItem {
  id: number;
  blocked_date: string; // YYYY-MM-DD
  start_time: string | null; // null => full day blocked
  end_time: string | null;
  reason: string;
}

export interface GalleryImageItem {
  id: number;
  title: string;
  caption: string;
  image_url: string;
  category: string;
  sort_order: number;
  is_visible: number;
}

export interface CustomerRecord {
  id: number;
  full_name: string;
  phone: string;
  email: string;
  total_visits: number;
  last_visit_date: string | null;
  created_at: string;
}

export interface AppointmentRecord {
  id: number;
  booking_ref: string;
  service_id: number;
  service_name: string;
  duration_minutes: number;
  price_inr: number | null;
  price_label: string;
  customer_id: number;
  customer_name: string;
  customer_phone: string;
  customer_email: string;
  appointment_date: string; // YYYY-MM-DD
  start_time: string; // HH:mm
  end_time: string; // HH:mm
  status: AppointmentStatus;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface ClinicSettings {
  buffer_minutes: number;
  slot_interval_minutes: number;
  cancellation_notice_hours: number;
  max_advance_days: number;
  auto_confirm: number;
  clinic_phone: string;
  whatsapp_number: string;
}

export interface TimeSlotOption {
  time: string; // HH:mm
  label: string; // e.g., 10:00 AM
  session: 'morning' | 'evening';
  available: boolean;
  reason?: string;
}

export interface EnquiryRecord {
  id: number;
  full_name: string;
  phone: string;
  email: string;
  message: string;
  status: 'new' | 'replied';
  created_at: string;
}

export interface ClinicBootstrapPayload {
  services: ServiceItem[];
  businessHours: BusinessHourSession[];
  blockedDates: BlockedDateItem[];
  gallery: GalleryImageItem[];
  settings: ClinicSettings;
}

export interface AdminDashboardData {
  appointments: AppointmentRecord[];
  customers: CustomerRecord[];
  services: ServiceItem[];
  businessHours: BusinessHourSession[];
  blockedDates: BlockedDateItem[];
  gallery: GalleryImageItem[];
  enquiries: EnquiryRecord[];
  settings: ClinicSettings;
  analytics: {
    totalAppointments: number;
    todayCount: number;
    upcomingCount: number;
    pendingCount: number;
    confirmedCount: number;
    completedCount: number;
    cancelledCount: number;
    totalCustomers: number;
  };
}
