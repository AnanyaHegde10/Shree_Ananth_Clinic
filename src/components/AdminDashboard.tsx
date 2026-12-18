import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  CalendarOff,
  Check,
  CheckCircle2,
  Clock,
  Image as ImageIcon,
  Layers,
  Lock,
  LogOut,
  Mail,
  Pencil,
  Plus,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { CLINIC_PROFILE } from '../data/clinicProfile.ts';
import type {
  AdminDashboardData,
  AppointmentRecord,
  AppointmentStatus,
  BusinessHourSession,
  ServiceItem,
  TimeSlotOption,
} from '../types.ts';
import { formatDisplayDate, formatTime12h } from '../utils/booking.ts';
import { ClinicImage } from './ClinicImage.tsx';

interface AdminDashboardProps {
  onClose: () => void;
  onPublicDataChanged: () => void;
}

type AdminTab =
  | 'appointments'
  | 'customers'
  | 'services'
  | 'schedule'
  | 'gallery'
  | 'enquiries';

type ApptFilter =
  | 'all'
  | 'today'
  | 'upcoming'
  | 'pending'
  | 'confirmed'
  | 'completed'
  | 'cancelled';

function getTodayIST(): string {
  const ist = new Date(Date.now() + 330 * 60 * 1000);
  return `${ist.getUTCFullYear()}-${String(ist.getUTCMonth() + 1).padStart(2, '0')}-${String(ist.getUTCDate()).padStart(2, '0')}`;
}

export function AdminDashboard({ onClose, onPublicDataChanged }: AdminDashboardProps) {
  const [token, setToken] = useState<string | null>(null);
  const [authStatus, setAuthStatus] = useState<{
    loading: boolean;
    requiresClaim: boolean;
    hasEnvPasscode: boolean;
  }>({ loading: true, requiresClaim: false, hasEnvPasscode: false });

  const [passwordInput, setPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [authError, setAuthError] = useState('');
  const [authSubmitting, setAuthSubmitting] = useState(false);

  const [activeTab, setActiveTab] = useState<AdminTab>('appointments');
  const [dashboard, setDashboard] = useState<AdminDashboardData | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [actionBanner, setActionBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null,
  );

  // Appointments filters & edit/manage modal
  const [apptFilter, setApptFilter] = useState<ApptFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [editingAppt, setEditingAppt] = useState<AppointmentRecord | null>(null);
  const [editForm, setEditForm] = useState({
    serviceId: 0,
    appointmentDate: '',
    startTime: '',
    status: 'confirmed' as AppointmentStatus,
    customerName: '',
    customerPhone: '',
    customerEmail: '',
    notes: '',
  });
  const [editSlots, setEditSlots] = useState<TimeSlotOption[]>([]);
  const [editSaving, setEditSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  // Service editor state
  const [editingService, setEditingService] = useState<ServiceItem | null>(null);
  const [newServiceOpen, setNewServiceOpen] = useState(false);
  const [svcForm, setSvcForm] = useState({
    name: '',
    description: '',
    duration_minutes: 20,
    price_inr: '',
    price_label: 'Consultation fee at clinic',
    image_url: CLINIC_PROFILE.images.generalConsultation as string,
  });

  // Schedule editor state
  const [hoursDraft, setHoursDraft] = useState<BusinessHourSession[]>([]);
  const [settingsDraft, setSettingsDraft] = useState({
    buffer_minutes: 5,
    slot_interval_minutes: 15,
    cancellation_notice_hours: 2,
    max_advance_days: 30,
    auto_confirm: 1,
  });
  const [blockForm, setBlockForm] = useState({
    blocked_date: getTodayIST(),
    partial: false,
    start_time: '10:00',
    end_time: '13:30',
    reason: 'Public Holiday',
  });

  // Gallery add state
  const [galleryForm, setGalleryForm] = useState({
    title: '',
    caption: '',
    category: 'Clinic Interior',
    image_url: CLINIC_PROFILE.images.hero as string,
  });

  const authHeaders = useCallback(
    (extra?: Record<string, string>) => ({
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...extra,
    }),
    [token],
  );

  useEffect(() => {
    fetch('/api/admin/auth-status')
      .then((res) => res.json())
      .then((data) => {
        setAuthStatus({
          loading: false,
          requiresClaim: Boolean(data.requiresClaim),
          hasEnvPasscode: Boolean(data.hasEnvPasscode),
        });
      })
      .catch(() => {
        setAuthStatus({ loading: false, requiresClaim: false, hasEnvPasscode: false });
      });
  }, []);

  const loadDashboard = useCallback(async () => {
    if (!token) return;
    setLoadingData(true);
    try {
      const res = await fetch('/api/admin/dashboard', { headers: authHeaders() });
      if (res.status === 401) {
        setToken(null);
        setAuthError('Your session expired. Please sign in again.');
        return;
      }
      const data = (await res.json()) as AdminDashboardData;
      setDashboard(data);
      setHoursDraft(data.businessHours);
      setSettingsDraft({
        buffer_minutes: data.settings.buffer_minutes,
        slot_interval_minutes: data.settings.slot_interval_minutes,
        cancellation_notice_hours: data.settings.cancellation_notice_hours,
        max_advance_days: data.settings.max_advance_days,
        auto_confirm: data.settings.auto_confirm,
      });
    } catch {
      setActionBanner({ type: 'err', text: 'Failed to load clinic dashboard data.' });
    } finally {
      setLoadingData(false);
    }
  }, [token, authHeaders]);

  useEffect(() => {
    if (token) {
      loadDashboard();
    }
  }, [token, loadDashboard]);

  // Load available slots when admin opens or changes date/service in Edit modal
  useEffect(() => {
    if (!editingAppt || !editForm.appointmentDate || !editForm.serviceId) return;
    fetch(
      `/api/slots?date=${encodeURIComponent(editForm.appointmentDate)}&serviceId=${editForm.serviceId}&ignoreAppointmentId=${editingAppt.id}`,
    )
      .then((res) => res.json())
      .then((data) => {
        const available = (data.slots || []).filter((s: TimeSlotOption) => s.available) as TimeSlotOption[];
        setEditSlots(available);
        setEditForm((prev) => {
          if (
            prev.appointmentDate === editingAppt.appointment_date &&
            prev.serviceId === editingAppt.service_id &&
            prev.startTime === editingAppt.start_time
          ) {
            return prev;
          }
          if (available.some((s) => s.time === prev.startTime)) {
            return prev;
          }
          return { ...prev, startTime: available[0]?.time || '' };
        });
      })
      .catch(() => setEditSlots([]));
  }, [editingAppt, editForm.appointmentDate, editForm.serviceId]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    if (authStatus.requiresClaim && passwordInput !== confirmPasswordInput) {
      setAuthError('Passwords do not match.');
      return;
    }

    setAuthSubmitting(true);
    try {
      const endpoint = authStatus.requiresClaim ? '/api/admin/claim' : '/api/admin/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: passwordInput }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Authentication failed.');
      setToken(data.token);
      setPasswordInput('');
      setConfirmPasswordInput('');
      setAuthStatus((prev) => ({ ...prev, requiresClaim: false }));
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const todayISO = useMemo(() => getTodayIST(), []);

  const filteredAppointments = useMemo(() => {
    if (!dashboard) return [];
    return dashboard.appointments.filter((a) => {
      if (apptFilter === 'today' && (a.appointment_date !== todayISO || a.status === 'cancelled')) {
        return false;
      }
      if (
        apptFilter === 'upcoming' &&
        (a.appointment_date < todayISO || (a.status !== 'pending' && a.status !== 'confirmed'))
      ) {
        return false;
      }
      if (
        (apptFilter === 'pending' ||
          apptFilter === 'confirmed' ||
          apptFilter === 'completed' ||
          apptFilter === 'cancelled') &&
        a.status !== apptFilter
      ) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        return (
          a.booking_ref.toLowerCase().includes(q) ||
          a.customer_name.toLowerCase().includes(q) ||
          a.customer_phone.toLowerCase().includes(q) ||
          a.service_name.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [dashboard, apptFilter, searchQuery, todayISO]);

  const updateApptStatus = async (id: number, status: AppointmentStatus) => {
    setActionBanner(null);
    const res = await fetch(`/api/admin/appointments/${id}`, {
      method: 'PATCH',
      headers: authHeaders(),
      body: JSON.stringify({ status }),
    });
    const data = await res.json();
    if (!res.ok) {
      setActionBanner({ type: 'err', text: data.error || 'Could not update appointment.' });
      return;
    }
    setActionBanner({ type: 'ok', text: `Appointment updated to ${status}.` });
    await loadDashboard();
  };

  const openEditAppointment = (appt: AppointmentRecord) => {
    setConfirmDeleteId(null);
    setEditingAppt(appt);
    setEditForm({
      serviceId: appt.service_id,
      appointmentDate: appt.appointment_date,
      startTime: appt.start_time,
      status: appt.status,
      customerName: appt.customer_name,
      customerPhone: appt.customer_phone,
      customerEmail: appt.customer_email || '',
      notes: appt.notes || '',
    });
  };

  const submitEditAppointment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAppt) return;
    setActionBanner(null);
    setEditSaving(true);
    try {
      const res = await fetch(`/api/admin/appointments/${editingAppt.id}`, {
        method: 'PATCH',
        headers: authHeaders(),
        body: JSON.stringify({
          serviceId: editForm.serviceId,
          appointmentDate: editForm.appointmentDate,
          startTime: editForm.startTime,
          status: editForm.status,
          customerName: editForm.customerName,
          customerPhone: editForm.customerPhone,
          customerEmail: editForm.customerEmail,
          notes: editForm.notes,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setActionBanner({ type: 'err', text: data.error || 'Could not update appointment.' });
        return;
      }
      setEditingAppt(null);
      setActionBanner({ type: 'ok', text: `Appointment ${editingAppt.booking_ref} updated.` });
      await loadDashboard();
    } finally {
      setEditSaving(false);
    }
  };

  const deleteAppointment = async (id: number, ref: string) => {
    setActionBanner(null);
    const res = await fetch(`/api/admin/appointments/${id}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    const data = await res.json();
    if (!res.ok) {
      setActionBanner({ type: 'err', text: data.error || 'Could not delete appointment.' });
      return;
    }
    setEditingAppt(null);
    setConfirmDeleteId(null);
    setActionBanner({ type: 'ok', text: `Appointment ${ref} deleted.` });
    await loadDashboard();
  };

  const saveService = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionBanner(null);
    const payload = {
      name: svcForm.name,
      description: svcForm.description,
      duration_minutes: Number(svcForm.duration_minutes),
      price_inr: svcForm.price_inr.trim() === '' ? null : Number(svcForm.price_inr),
      price_label: svcForm.price_label,
      image_url: svcForm.image_url,
    };

    const url = editingService
      ? `/api/admin/services/${editingService.id}`
      : '/api/admin/services';
    const method = editingService ? 'PATCH' : 'POST';

    const res = await fetch(url, {
      method,
      headers: authHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      setActionBanner({ type: 'err', text: data.error || 'Unable to save service.' });
      return;
    }
    setEditingService(null);
    setNewServiceOpen(false);
    setActionBanner({ type: 'ok', text: 'Service catalog updated.' });
    await loadDashboard();
    onPublicDataChanged();
  };

  const toggleServiceActive = async (svc: ServiceItem) => {
    const res = await fetch(`/api/admin/services/${svc.id}`, {
      method: 'PATCH',
      headers: authHeaders(),
      body: JSON.stringify({ is_active: svc.is_active ? 0 : 1 }),
    });
    if (res.ok) {
      await loadDashboard();
      onPublicDataChanged();
    }
  };

  const deleteService = async (id: number) => {
    const res = await fetch(`/api/admin/services/${id}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    if (res.ok) {
      setActionBanner({ type: 'ok', text: 'Service removed or archived.' });
      await loadDashboard();
      onPublicDataChanged();
    }
  };

  const saveHoursAndSettings = async () => {
    setActionBanner(null);
    const [hoursRes, settingsRes] = await Promise.all([
      fetch('/api/admin/business-hours', {
        method: 'PUT',
        headers: authHeaders(),
        body: JSON.stringify({ hours: hoursDraft }),
      }),
      fetch('/api/admin/settings', {
        method: 'PATCH',
        headers: authHeaders(),
        body: JSON.stringify(settingsDraft),
      }),
    ]);

    if (!hoursRes.ok || !settingsRes.ok) {
      setActionBanner({ type: 'err', text: 'Failed to save schedule settings.' });
      return;
    }
    setActionBanner({ type: 'ok', text: 'Opening hours and booking policies saved.' });
    await loadDashboard();
    onPublicDataChanged();
  };

  const addBlockedDate = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionBanner(null);
    const res = await fetch('/api/admin/blocked-dates', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        blocked_date: blockForm.blocked_date,
        start_time: blockForm.partial ? blockForm.start_time : null,
        end_time: blockForm.partial ? blockForm.end_time : null,
        reason: blockForm.reason,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setActionBanner({ type: 'err', text: data.error || 'Could not block date.' });
      return;
    }
    setActionBanner({ type: 'ok', text: 'Unavailable date/slot added.' });
    await loadDashboard();
    onPublicDataChanged();
  };

  const removeBlockedDate = async (id: number) => {
    const res = await fetch(`/api/admin/blocked-dates/${id}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    if (res.ok) {
      await loadDashboard();
      onPublicDataChanged();
    }
  };

  const addGalleryPhoto = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionBanner(null);
    const res = await fetch('/api/admin/gallery', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify(galleryForm),
    });
    const data = await res.json();
    if (!res.ok) {
      setActionBanner({ type: 'err', text: data.error || 'Could not add gallery image.' });
      return;
    }
    setGalleryForm((prev) => ({ ...prev, title: '', caption: '' }));
    setActionBanner({ type: 'ok', text: 'Gallery image added.' });
    await loadDashboard();
    onPublicDataChanged();
  };

  const toggleGalleryVisibility = async (id: number, current: number) => {
    const res = await fetch(`/api/admin/gallery/${id}`, {
      method: 'PATCH',
      headers: authHeaders(),
      body: JSON.stringify({ is_visible: current ? 0 : 1 }),
    });
    if (res.ok) {
      await loadDashboard();
      onPublicDataChanged();
    }
  };

  const deleteGalleryPhoto = async (id: number) => {
    const res = await fetch(`/api/admin/gallery/${id}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    if (res.ok) {
      await loadDashboard();
      onPublicDataChanged();
    }
  };

  const markEnquiryReplied = async (id: number) => {
    const res = await fetch(`/api/admin/enquiries/${id}`, {
      method: 'PATCH',
      headers: authHeaders(),
      body: JSON.stringify({ status: 'replied' }),
    });
    if (res.ok) await loadDashboard();
  };

  // Auth Gate Screen
  if (!token) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] flex flex-col justify-center items-center px-4 py-12">
        <div className="w-full max-w-md bg-white rounded-2xl border border-[#1C241E]/12 p-7 sm:p-9">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#465148] hover:text-[#1C241E] mb-6 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Clinic Website</span>
          </button>

          <div className="flex items-center gap-2.5 text-[#14532D] mb-2">
            <Lock className="w-5 h-5" aria-hidden="true" />
            <span className="text-xs font-semibold tracking-wide">Clinic Owner Portal</span>
          </div>

          <h1 className="font-editorial text-2xl font-semibold text-[#1C241E] mb-2">
            {authStatus.requiresClaim ? 'Set Owner Admin Password' : 'Owner Sign In'}
          </h1>
          <p className="text-sm text-[#465148] mb-6">
            {authStatus.requiresClaim
              ? 'First-time setup: create a secure password (minimum 6 characters) to protect the Shree Ananth Clinic dashboard.'
              : 'Enter your clinic owner passcode to manage appointments, services, hours, and gallery.'}
          </p>

          {authError && (
            <div
              role="alert"
              className="mb-4 p-3 rounded-lg border border-red-200 bg-red-50 text-xs sm:text-sm text-red-800 flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{authError}</span>
            </div>
          )}

          {authStatus.loading ? (
            <div className="h-28 rounded-lg bg-[#F1EFEA] animate-pulse" />
          ) : (
            <form onSubmit={handleAuthSubmit} className="space-y-4">
              <div>
                <label htmlFor="admin-password" className="block text-sm font-medium text-[#1C241E] mb-1.5">
                  {authStatus.requiresClaim ? 'Create Password' : 'Admin Password'}
                </label>
                <input
                  id="admin-password"
                  type="password"
                  required
                  minLength={6}
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="Enter password"
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#1C241E]/20 focus:outline-none focus:border-[#14532D]"
                />
              </div>

              {authStatus.requiresClaim && (
                <div>
                  <label
                    htmlFor="admin-password-confirm"
                    className="block text-sm font-medium text-[#1C241E] mb-1.5"
                  >
                    Confirm Password
                  </label>
                  <input
                    id="admin-password-confirm"
                    type="password"
                    required
                    minLength={6}
                    value={confirmPasswordInput}
                    onChange={(e) => setConfirmPasswordInput(e.target.value)}
                    placeholder="Re-enter password"
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#1C241E]/20 focus:outline-none focus:border-[#14532D]"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={authSubmitting}
                className="w-full py-3 px-4 text-sm font-semibold text-white bg-[#14532D] hover:bg-[#114224] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
              >
                {authSubmitting
                  ? 'Verifying...'
                  : authStatus.requiresClaim
                    ? 'Claim Owner Access'
                    : 'Sign In to Dashboard'}
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  const navItems: Array<{ id: AdminTab; label: string; icon: typeof Calendar }> = [
    { id: 'appointments', label: 'Appointments', icon: Calendar },
    { id: 'customers', label: 'Patients', icon: Users },
    { id: 'services', label: 'Services & Pricing', icon: Layers },
    { id: 'schedule', label: 'Hours & Blocked Dates', icon: Clock },
    { id: 'gallery', label: 'Gallery', icon: ImageIcon },
    { id: 'enquiries', label: 'Enquiries', icon: Mail },
  ];

  return (
    <div className="min-h-screen bg-[#FAF8F5] flex flex-col lg:flex-row">
      {/* Sidebar */}
      <aside className="lg:w-64 bg-[#1C241E] text-white shrink-0 flex flex-col justify-between p-5">
        <div>
          <div className="pb-5 mb-5 border-b border-white/12">
            <div className="font-editorial text-lg font-semibold">Shree Ananth Clinic</div>
            <div className="text-xs text-[#A7B2A9] mt-0.5">Owner Administration</div>
          </div>

          <nav className="flex lg:flex-col gap-1.5 overflow-x-auto pb-2 lg:pb-0" aria-label="Admin sections">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg text-xs sm:text-sm font-medium whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#14532D] text-white'
                      : 'text-[#C6CEC7] hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="pt-5 mt-5 border-t border-white/12 flex lg:flex-col gap-2">
          <button
            type="button"
            onClick={onClose}
            className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-[#C6CEC7] hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>View Public Site</span>
          </button>
          <button
            type="button"
            onClick={() => setToken(null)}
            className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-[#E5A9A9] hover:bg-white/10 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 min-w-0 p-5 sm:p-8 lg:p-10 max-w-6xl">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-6 mb-6 border-b border-[#1C241E]/10">
          <div>
            <div className="text-xs text-[#465148]">
              Admin Console / {navItems.find((n) => n.id === activeTab)?.label}
            </div>
            <h1 className="font-editorial text-2xl sm:text-3xl font-semibold text-[#1C241E] mt-1">
              {navItems.find((n) => n.id === activeTab)?.label}
            </h1>
          </div>

          <button
            type="button"
            onClick={loadDashboard}
            className="px-4 py-2 text-xs font-semibold text-[#1C241E] bg-white border border-[#1C241E]/15 hover:bg-[#F1EFEA] rounded-lg cursor-pointer"
          >
            Refresh Data
          </button>
        </div>

        {actionBanner && (
          <div
            role="status"
            className={`mb-6 p-3.5 rounded-lg border text-sm flex items-center justify-between gap-3 ${
              actionBanner.type === 'ok'
                ? 'bg-[#F4F8F4] border-[#14532D]/25 text-[#14532D]'
                : 'bg-red-50 border-red-200 text-red-800'
            }`}
          >
            <div className="flex items-center gap-2">
              {actionBanner.type === 'ok' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0" />
              )}
              <span>{actionBanner.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setActionBanner(null)}
              aria-label="Dismiss notification"
              className="cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {loadingData || !dashboard ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-24 rounded-xl bg-white border border-[#1C241E]/10 animate-pulse" />
              ))}
            </div>
            <div className="h-64 rounded-xl bg-white border border-[#1C241E]/10 animate-pulse" />
          </div>
        ) : (
          <>
            {/* Analytics KPI Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-8">
              <div className="bg-white rounded-xl border border-[#1C241E]/10 p-4">
                <div className="text-xs text-[#465148]">Today&apos;s Visits</div>
                <div className="text-2xl font-semibold text-[#1C241E] mt-1 tabular-nums">
                  {dashboard.analytics.todayCount}
                </div>
              </div>
              <div className="bg-white rounded-xl border border-[#1C241E]/10 p-4">
                <div className="text-xs text-[#465148]">Upcoming</div>
                <div className="text-2xl font-semibold text-[#14532D] mt-1 tabular-nums">
                  {dashboard.analytics.upcomingCount}
                </div>
              </div>
              <div className="bg-white rounded-xl border border-[#1C241E]/10 p-4">
                <div className="text-xs text-[#465148]">Pending / Confirmed</div>
                <div className="text-2xl font-semibold text-[#1C241E] mt-1 tabular-nums">
                  {dashboard.analytics.pendingCount} / {dashboard.analytics.confirmedCount}
                </div>
              </div>
              <div className="bg-white rounded-xl border border-[#1C241E]/10 p-4">
                <div className="text-xs text-[#465148]">Completed / Total</div>
                <div className="text-2xl font-semibold text-[#1C241E] mt-1 tabular-nums">
                  {dashboard.analytics.completedCount} / {dashboard.analytics.totalAppointments}
                </div>
              </div>
            </div>

            {/* TAB: APPOINTMENTS */}
            {activeTab === 'appointments' && (
              <div className="bg-white rounded-2xl border border-[#1C241E]/12 overflow-hidden">
                <div className="p-4 sm:p-5 border-b border-[#1C241E]/10 flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="flex flex-wrap gap-1 p-1 bg-[#FAF8F5] rounded-lg border border-[#1C241E]/10">
                    {(
                      [
                        ['all', 'All'],
                        ['today', 'Today'],
                        ['upcoming', 'Upcoming'],
                        ['pending', 'Pending'],
                        ['confirmed', 'Confirmed'],
                        ['completed', 'Completed'],
                        ['cancelled', 'Cancelled'],
                      ] as Array<[ApptFilter, string]>
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setApptFilter(key)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                          apptFilter === key
                            ? 'bg-white text-[#1C241E] shadow-xs'
                            : 'text-[#465148] hover:text-[#1C241E]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  <div className="relative">
                    <Search className="w-4 h-4 text-[#465148] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search ref, patient, phone..."
                      aria-label="Search appointments"
                      className="pl-9 pr-3 py-2 text-xs sm:text-sm rounded-lg border border-[#1C241E]/15 w-full md:w-64 focus:outline-none focus:border-[#14532D]"
                    />
                  </div>
                </div>

                {filteredAppointments.length === 0 ? (
                  <div className="p-10 text-center text-sm text-[#465148]">
                    No appointments match this filter yet.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs sm:text-sm">
                      <thead>
                        <tr className="border-b border-[#1C241E]/10 bg-[#FAF8F5] text-[#465148] font-medium">
                          <th className="py-3 px-4">Ref</th>
                          <th className="py-3 px-4">Patient</th>
                          <th className="py-3 px-4">Service</th>
                          <th className="py-3 px-4">Date &amp; Time</th>
                          <th className="py-3 px-4">Status</th>
                          <th className="py-3 px-4 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#1C241E]/10">
                        {filteredAppointments.map((appt) => (
                          <tr key={appt.id} className="hover:bg-[#FAF8F5]/70">
                            <td className="py-3.5 px-4 font-mono text-xs text-[#14532D] whitespace-nowrap">
                              {appt.booking_ref}
                            </td>
                            <td className="py-3.5 px-4">
                              <div className="font-semibold text-[#1C241E]">{appt.customer_name}</div>
                              <div className="text-xs text-[#465148] tabular-nums">
                                {appt.customer_phone}
                              </div>
                            </td>
                            <td className="py-3.5 px-4">
                              <div className="text-[#1C241E]">{appt.service_name}</div>
                              {appt.notes && (
                                <div className="text-xs text-[#465148] max-w-xs truncate">
                                  Note: {appt.notes}
                                </div>
                              )}
                            </td>
                            <td className="py-3.5 px-4 tabular-nums whitespace-nowrap">
                              <div>{formatDisplayDate(appt.appointment_date)}</div>
                              <div className="text-xs text-[#465148]">
                                {formatTime12h(appt.start_time)} – {formatTime12h(appt.end_time)}
                              </div>
                            </td>
                            <td className="py-3.5 px-4 capitalize font-medium">
                              <span
                                className={
                                  appt.status === 'confirmed'
                                    ? 'text-[#16A34A]'
                                    : appt.status === 'pending'
                                      ? 'text-[#D97706]'
                                      : appt.status === 'cancelled'
                                        ? 'text-[#DC2626]'
                                        : 'text-[#1C241E]'
                                }
                              >
                                {appt.status}
                              </span>
                            </td>
                            <td className="py-3.5 px-4 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                {appt.status === 'pending' && (
                                  <button
                                    type="button"
                                    onClick={() => updateApptStatus(appt.id, 'confirmed')}
                                    className="px-2.5 py-1 text-xs font-medium bg-[#14532D] text-white rounded-md cursor-pointer"
                                  >
                                    Approve
                                  </button>
                                )}
                                {appt.status === 'confirmed' && (
                                  <button
                                    type="button"
                                    onClick={() => updateApptStatus(appt.id, 'completed')}
                                    className="px-2.5 py-1 text-xs font-medium bg-[#EEF2EC] text-[#14532D] rounded-md cursor-pointer"
                                  >
                                    Complete
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => openEditAppointment(appt)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium border border-[#1C241E]/20 rounded-md hover:bg-[#FAF8F5] cursor-pointer"
                                >
                                  <Pencil className="w-3 h-3" aria-hidden="true" />
                                  <span>View / Edit</span>
                                </button>
                                {appt.status !== 'cancelled' && appt.status !== 'completed' && (
                                  <button
                                    type="button"
                                    onClick={() => updateApptStatus(appt.id, 'cancelled')}
                                    className="px-2.5 py-1 text-xs font-medium text-red-700 border border-red-200 rounded-md hover:bg-red-50 cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* TAB: CUSTOMERS */}
            {activeTab === 'customers' && (
              <div className="bg-white rounded-2xl border border-[#1C241E]/12 overflow-hidden">
                {dashboard.customers.length === 0 ? (
                  <div className="p-10 text-center text-sm text-[#465148]">
                    Patient profiles will appear here automatically after the first appointment is booked.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs sm:text-sm">
                      <thead>
                        <tr className="border-b border-[#1C241E]/10 bg-[#FAF8F5] text-[#465148] font-medium">
                          <th className="py-3 px-4">Patient Name</th>
                          <th className="py-3 px-4">Mobile</th>
                          <th className="py-3 px-4">Email</th>
                          <th className="py-3 px-4 text-right">Active Visits</th>
                          <th className="py-3 px-4">Last Visit</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#1C241E]/10">
                        {dashboard.customers.map((c) => (
                          <tr key={c.id}>
                            <td className="py-3 px-4 font-semibold text-[#1C241E]">{c.full_name}</td>
                            <td className="py-3 px-4 tabular-nums">{c.phone}</td>
                            <td className="py-3 px-4 text-[#465148]">{c.email || '—'}</td>
                            <td className="py-3 px-4 text-right tabular-nums">{c.total_visits}</td>
                            <td className="py-3 px-4 tabular-nums text-[#465148]">
                              {c.last_visit_date ? formatDisplayDate(c.last_visit_date) : '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* TAB: SERVICES */}
            {activeTab === 'services' && (
              <div className="space-y-6">
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingService(null);
                      setSvcForm({
                        name: '',
                        description: '',
                        duration_minutes: 20,
                        price_inr: '',
                        price_label: 'Consultation fee at clinic',
                        image_url: CLINIC_PROFILE.images.generalConsultation,
                      });
                      setNewServiceOpen(true);
                    }}
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#14532D] hover:bg-[#114224] rounded-lg cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Add Service</span>
                  </button>
                </div>

                {(newServiceOpen || editingService) && (
                  <form
                    onSubmit={saveService}
                    className="bg-white rounded-2xl border border-[#1C241E]/12 p-6 space-y-4"
                  >
                    <h3 className="text-base font-semibold text-[#1C241E]">
                      {editingService ? `Edit: ${editingService.name}` : 'Add Consultation Service'}
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label htmlFor="svc-name" className="block text-xs font-medium text-[#465148] mb-1">
                          Service Name
                        </label>
                        <input
                          id="svc-name"
                          type="text"
                          required
                          value={svcForm.name}
                          onChange={(e) => setSvcForm((p) => ({ ...p, name: e.target.value }))}
                          className="w-full px-3 py-2 text-sm rounded-lg border border-[#1C241E]/20"
                        />
                      </div>
                      <div>
                        <label htmlFor="svc-duration" className="block text-xs font-medium text-[#465148] mb-1">
                          Duration (minutes)
                        </label>
                        <input
                          id="svc-duration"
                          type="number"
                          min={10}
                          max={180}
                          required
                          value={svcForm.duration_minutes}
                          onChange={(e) =>
                            setSvcForm((p) => ({ ...p, duration_minutes: Number(e.target.value) }))
                          }
                          className="w-full px-3 py-2 text-sm rounded-lg border border-[#1C241E]/20 tabular-nums"
                        />
                      </div>
                      <div>
                        <label htmlFor="svc-price" className="block text-xs font-medium text-[#465148] mb-1">
                          Fee in INR (leave blank to use fee label)
                        </label>
                        <input
                          id="svc-price"
                          type="number"
                          min={0}
                          value={svcForm.price_inr}
                          onChange={(e) => setSvcForm((p) => ({ ...p, price_inr: e.target.value }))}
                          placeholder="e.g., 300"
                          className="w-full px-3 py-2 text-sm rounded-lg border border-[#1C241E]/20 tabular-nums"
                        />
                      </div>
                      <div>
                        <label htmlFor="svc-label" className="block text-xs font-medium text-[#465148] mb-1">
                          Display Fee Label
                        </label>
                        <input
                          id="svc-label"
                          type="text"
                          value={svcForm.price_label}
                          onChange={(e) => setSvcForm((p) => ({ ...p, price_label: e.target.value }))}
                          className="w-full px-3 py-2 text-sm rounded-lg border border-[#1C241E]/20"
                        />
                      </div>
                    </div>
                    <div>
                      <label htmlFor="svc-desc" className="block text-xs font-medium text-[#465148] mb-1">
                        Description
                      </label>
                      <textarea
                        id="svc-desc"
                        rows={2}
                        required
                        value={svcForm.description}
                        onChange={(e) => setSvcForm((p) => ({ ...p, description: e.target.value }))}
                        className="w-full px-3 py-2 text-sm rounded-lg border border-[#1C241E]/20"
                      />
                    </div>
                    <div className="flex justify-end gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingService(null);
                          setNewServiceOpen(false);
                        }}
                        className="px-4 py-2 text-xs font-medium text-[#465148] cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="px-5 py-2 text-xs font-semibold text-white bg-[#14532D] rounded-lg cursor-pointer"
                      >
                        Save Service
                      </button>
                    </div>
                  </form>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {dashboard.services.map((svc) => (
                    <div
                      key={svc.id}
                      className="bg-white rounded-xl border border-[#1C241E]/12 p-5 flex flex-col justify-between gap-4"
                    >
                      <div>
                        <div className="flex items-center justify-between text-xs text-[#465148] mb-1 tabular-nums">
                          <span>
                            {svc.duration_minutes} min ·{' '}
                            {svc.price_inr !== null ? `₹${svc.price_inr}` : svc.price_label}
                          </span>
                          <span className={svc.is_active ? 'text-[#16A34A]' : 'text-[#DC2626]'}>
                            {svc.is_active ? 'Active' : 'Hidden'}
                          </span>
                        </div>
                        <h4 className="text-base font-semibold text-[#1C241E]">{svc.name}</h4>
                        <p className="text-xs text-[#465148] mt-1">{svc.description}</p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[#1C241E]/10">
                        <button
                          type="button"
                          onClick={() => {
                            setNewServiceOpen(false);
                            setEditingService(svc);
                            setSvcForm({
                              name: svc.name,
                              description: svc.description,
                              duration_minutes: svc.duration_minutes,
                              price_inr: svc.price_inr !== null ? String(svc.price_inr) : '',
                              price_label: svc.price_label,
                              image_url: svc.image_url,
                            });
                          }}
                          className="px-3 py-1.5 text-xs font-medium border border-[#1C241E]/20 rounded-md hover:bg-[#FAF8F5] cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleServiceActive(svc)}
                          className="px-3 py-1.5 text-xs font-medium border border-[#1C241E]/20 rounded-md hover:bg-[#FAF8F5] cursor-pointer"
                        >
                          {svc.is_active ? 'Hide' : 'Activate'}
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteService(svc.id)}
                          className="px-3 py-1.5 text-xs font-medium text-red-700 border border-red-200 rounded-md hover:bg-red-50 cursor-pointer ml-auto"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* TAB: SCHEDULE & BLOCKED DATES */}
            {activeTab === 'schedule' && (
              <div className="space-y-8">
                <div className="bg-white rounded-2xl border border-[#1C241E]/12 p-6">
                  <h3 className="text-base font-semibold text-[#1C241E] mb-4">
                    Weekly Opening Hours &amp; Booking Buffers
                  </h3>

                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 mb-6 pb-6 border-b border-[#1C241E]/10">
                    <div>
                      <label htmlFor="set-buffer" className="block text-xs text-[#465148] mb-1">
                        Buffer (min)
                      </label>
                      <input
                        id="set-buffer"
                        type="number"
                        min={0}
                        max={60}
                        value={settingsDraft.buffer_minutes}
                        onChange={(e) =>
                          setSettingsDraft((s) => ({ ...s, buffer_minutes: Number(e.target.value) }))
                        }
                        className="w-full px-3 py-2 text-sm rounded-lg border border-[#1C241E]/20 tabular-nums"
                      />
                    </div>
                    <div>
                      <label htmlFor="set-interval" className="block text-xs text-[#465148] mb-1">
                        Slot Interval (min)
                      </label>
                      <input
                        id="set-interval"
                        type="number"
                        min={10}
                        max={60}
                        value={settingsDraft.slot_interval_minutes}
                        onChange={(e) =>
                          setSettingsDraft((s) => ({
                            ...s,
                            slot_interval_minutes: Number(e.target.value),
                          }))
                        }
                        className="w-full px-3 py-2 text-sm rounded-lg border border-[#1C241E]/20 tabular-nums"
                      />
                    </div>
                    <div>
                      <label htmlFor="set-notice" className="block text-xs text-[#465148] mb-1">
                        Cancel Notice (hrs)
                      </label>
                      <input
                        id="set-notice"
                        type="number"
                        min={0}
                        max={72}
                        value={settingsDraft.cancellation_notice_hours}
                        onChange={(e) =>
                          setSettingsDraft((s) => ({
                            ...s,
                            cancellation_notice_hours: Number(e.target.value),
                          }))
                        }
                        className="w-full px-3 py-2 text-sm rounded-lg border border-[#1C241E]/20 tabular-nums"
                      />
                    </div>
                    <div>
                      <label htmlFor="set-advance" className="block text-xs text-[#465148] mb-1">
                        Max Advance (days)
                      </label>
                      <input
                        id="set-advance"
                        type="number"
                        min={1}
                        max={90}
                        value={settingsDraft.max_advance_days}
                        onChange={(e) =>
                          setSettingsDraft((s) => ({
                            ...s,
                            max_advance_days: Number(e.target.value),
                          }))
                        }
                        className="w-full px-3 py-2 text-sm rounded-lg border border-[#1C241E]/20 tabular-nums"
                      />
                    </div>
                    <div className="flex items-end">
                      <label className="flex items-center gap-2 text-xs font-medium text-[#1C241E] py-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(settingsDraft.auto_confirm)}
                          onChange={(e) =>
                            setSettingsDraft((s) => ({ ...s, auto_confirm: e.target.checked ? 1 : 0 }))
                          }
                        />
                        <span>Auto-confirm bookings</span>
                      </label>
                    </div>
                  </div>

                  <div className="space-y-3">
                    {hoursDraft.map((day, idx) => (
                      <div
                        key={day.day_of_week}
                        className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-center py-2.5 border-b border-[#1C241E]/8 last:border-b-0 text-xs sm:text-sm"
                      >
                        <div className="lg:col-span-2 flex items-center gap-2 font-semibold text-[#1C241E]">
                          <input
                            type="checkbox"
                            aria-label={`Open on ${day.day_name}`}
                            checked={Boolean(day.is_open)}
                            onChange={(e) => {
                              const next = [...hoursDraft];
                              next[idx] = { ...day, is_open: e.target.checked ? 1 : 0 };
                              setHoursDraft(next);
                            }}
                          />
                          <span>{day.day_name}</span>
                        </div>

                        <div className="lg:col-span-4 flex items-center gap-2">
                          <span className="text-xs text-[#465148] w-16">Morning:</span>
                          <input
                            type="time"
                            disabled={!day.is_open}
                            value={day.morning_start}
                            onChange={(e) => {
                              const next = [...hoursDraft];
                              next[idx] = { ...day, morning_start: e.target.value };
                              setHoursDraft(next);
                            }}
                            className="px-2 py-1 rounded border border-[#1C241E]/20 tabular-nums"
                          />
                          <span>–</span>
                          <input
                            type="time"
                            disabled={!day.is_open}
                            value={day.morning_end}
                            onChange={(e) => {
                              const next = [...hoursDraft];
                              next[idx] = { ...day, morning_end: e.target.value };
                              setHoursDraft(next);
                            }}
                            className="px-2 py-1 rounded border border-[#1C241E]/20 tabular-nums"
                          />
                        </div>

                        <div className="lg:col-span-6 flex flex-wrap items-center gap-2">
                          <label className="flex items-center gap-1.5 text-xs text-[#465148] cursor-pointer">
                            <input
                              type="checkbox"
                              disabled={!day.is_open}
                              checked={Boolean(day.evening_enabled)}
                              onChange={(e) => {
                                const next = [...hoursDraft];
                                next[idx] = { ...day, evening_enabled: e.target.checked ? 1 : 0 };
                                setHoursDraft(next);
                              }}
                            />
                            <span>Evening:</span>
                          </label>
                          <input
                            type="time"
                            disabled={!day.is_open || !day.evening_enabled}
                            value={day.evening_start}
                            onChange={(e) => {
                              const next = [...hoursDraft];
                              next[idx] = { ...day, evening_start: e.target.value };
                              setHoursDraft(next);
                            }}
                            className="px-2 py-1 rounded border border-[#1C241E]/20 tabular-nums disabled:opacity-40"
                          />
                          <span>–</span>
                          <input
                            type="time"
                            disabled={!day.is_open || !day.evening_enabled}
                            value={day.evening_end}
                            onChange={(e) => {
                              const next = [...hoursDraft];
                              next[idx] = { ...day, evening_end: e.target.value };
                              setHoursDraft(next);
                            }}
                            className="px-2 py-1 rounded border border-[#1C241E]/20 tabular-nums disabled:opacity-40"
                          />
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="mt-6 flex justify-end">
                    <button
                      type="button"
                      onClick={saveHoursAndSettings}
                      className="px-6 py-2.5 text-sm font-semibold text-white bg-[#14532D] hover:bg-[#114224] rounded-lg cursor-pointer"
                    >
                      Save Hours &amp; Settings
                    </button>
                  </div>
                </div>

                {/* Blocked Dates */}
                <div className="bg-white rounded-2xl border border-[#1C241E]/12 p-6">
                  <h3 className="text-base font-semibold text-[#1C241E] flex items-center gap-2 mb-4">
                    <CalendarOff className="w-4 h-4 text-[#14532D]" />
                    <span>Block Unavailable Dates or Time Slots</span>
                  </h3>

                  <form onSubmit={addBlockedDate} className="grid grid-cols-1 sm:grid-cols-4 gap-3 mb-6">
                    <div>
                      <label htmlFor="blk-date" className="block text-xs text-[#465148] mb-1">
                        Date
                      </label>
                      <input
                        id="blk-date"
                        type="date"
                        required
                        value={blockForm.blocked_date}
                        onChange={(e) => setBlockForm((b) => ({ ...b, blocked_date: e.target.value }))}
                        className="w-full px-3 py-2 text-sm rounded-lg border border-[#1C241E]/20"
                      />
                    </div>
                    <div>
                      <label htmlFor="blk-reason" className="block text-xs text-[#465148] mb-1">
                        Reason
                      </label>
                      <input
                        id="blk-reason"
                        type="text"
                        required
                        value={blockForm.reason}
                        onChange={(e) => setBlockForm((b) => ({ ...b, reason: e.target.value }))}
                        className="w-full px-3 py-2 text-sm rounded-lg border border-[#1C241E]/20"
                      />
                    </div>
                    <div className="flex flex-col justify-end">
                      <label className="flex items-center gap-2 text-xs text-[#1C241E] py-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={blockForm.partial}
                          onChange={(e) => setBlockForm((b) => ({ ...b, partial: e.target.checked }))}
                        />
                        <span>Partial time range only</span>
                      </label>
                      {blockForm.partial && (
                        <div className="flex items-center gap-1 mt-1">
                          <input
                            type="time"
                            value={blockForm.start_time}
                            onChange={(e) =>
                              setBlockForm((b) => ({ ...b, start_time: e.target.value }))
                            }
                            className="px-2 py-1 text-xs rounded border border-[#1C241E]/20"
                          />
                          <input
                            type="time"
                            value={blockForm.end_time}
                            onChange={(e) =>
                              setBlockForm((b) => ({ ...b, end_time: e.target.value }))
                            }
                            className="px-2 py-1 text-xs rounded border border-[#1C241E]/20"
                          />
                        </div>
                      )}
                    </div>
                    <div className="flex items-end">
                      <button
                        type="submit"
                        className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-[#14532D] hover:bg-[#114224] rounded-lg cursor-pointer"
                      >
                        Block Date
                      </button>
                    </div>
                  </form>

                  {dashboard.blockedDates.length === 0 ? (
                    <p className="text-xs text-[#465148]">No holidays or blocked dates configured.</p>
                  ) : (
                    <div className="divide-y divide-[#1C241E]/10 border-t border-[#1C241E]/10">
                      {dashboard.blockedDates.map((b) => (
                        <div key={b.id} className="py-3 flex items-center justify-between gap-4 text-sm">
                          <div>
                            <span className="font-semibold text-[#1C241E] tabular-nums">
                              {formatDisplayDate(b.blocked_date)}
                            </span>
                            <span className="text-[#465148] ml-2">
                              {b.start_time && b.end_time
                                ? `(${formatTime12h(b.start_time)} – ${formatTime12h(b.end_time)})`
                                : '(Full Day)'}
                            </span>
                            <span className="text-[#465148] ml-2">· {b.reason}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeBlockedDate(b.id)}
                            aria-label={`Remove block for ${b.blocked_date}`}
                            className="text-red-700 hover:bg-red-50 p-1.5 rounded-md cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB: GALLERY */}
            {activeTab === 'gallery' && (
              <div className="space-y-6">
                <form
                  onSubmit={addGalleryPhoto}
                  className="bg-white rounded-2xl border border-[#1C241E]/12 p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
                >
                  <div>
                    <label htmlFor="gal-title" className="block text-xs text-[#465148] mb-1">
                      Title
                    </label>
                    <input
                      id="gal-title"
                      type="text"
                      required
                      value={galleryForm.title}
                      onChange={(e) => setGalleryForm((g) => ({ ...g, title: e.target.value }))}
                      placeholder="Photo title"
                      className="w-full px-3 py-2 text-sm rounded-lg border border-[#1C241E]/20"
                    />
                  </div>
                  <div>
                    <label htmlFor="gal-cat" className="block text-xs text-[#465148] mb-1">
                      Category
                    </label>
                    <input
                      id="gal-cat"
                      type="text"
                      required
                      value={galleryForm.category}
                      onChange={(e) => setGalleryForm((g) => ({ ...g, category: e.target.value }))}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-[#1C241E]/20"
                    />
                  </div>
                  <div>
                    <label htmlFor="gal-url" className="block text-xs text-[#465148] mb-1">
                      Image URL
                    </label>
                    <input
                      id="gal-url"
                      type="text"
                      required
                      value={galleryForm.image_url}
                      onChange={(e) => setGalleryForm((g) => ({ ...g, image_url: e.target.value }))}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-[#1C241E]/20"
                    />
                  </div>
                  <div className="flex items-end">
                    <button
                      type="submit"
                      className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-[#14532D] hover:bg-[#114224] rounded-lg cursor-pointer"
                    >
                      Add Photograph
                    </button>
                  </div>
                  <div className="sm:col-span-2 lg:col-span-4">
                    <label htmlFor="gal-cap" className="block text-xs text-[#465148] mb-1">
                      Caption
                    </label>
                    <input
                      id="gal-cap"
                      type="text"
                      value={galleryForm.caption}
                      onChange={(e) => setGalleryForm((g) => ({ ...g, caption: e.target.value }))}
                      placeholder="Short description shown in lightbox"
                      className="w-full px-3 py-2 text-sm rounded-lg border border-[#1C241E]/20"
                    />
                  </div>
                </form>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                  {dashboard.gallery.map((img) => (
                    <div
                      key={img.id}
                      className="bg-white rounded-xl border border-[#1C241E]/12 overflow-hidden flex flex-col justify-between"
                    >
                      <div className="aspect-[4/3] bg-[#ECE9E1]">
                        <ClinicImage
                          src={img.image_url}
                          alt={img.title}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="p-4">
                        <div className="text-xs text-[#465148]">{img.category}</div>
                        <div className="text-sm font-semibold text-[#1C241E]">{img.title}</div>
                        <div className="flex items-center justify-between gap-2 mt-4 pt-3 border-t border-[#1C241E]/10">
                          <button
                            type="button"
                            onClick={() => toggleGalleryVisibility(img.id, img.is_visible)}
                            className="px-3 py-1 text-xs font-medium border border-[#1C241E]/20 rounded-md cursor-pointer"
                          >
                            {img.is_visible ? 'Hide' : 'Show'}
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteGalleryPhoto(img.id)}
                            className="px-3 py-1 text-xs font-medium text-red-700 border border-red-200 rounded-md cursor-pointer"
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* TAB: ENQUIRIES */}
            {activeTab === 'enquiries' && (
              <div className="bg-white rounded-2xl border border-[#1C241E]/12 divide-y divide-[#1C241E]/10">
                {dashboard.enquiries.length === 0 ? (
                  <div className="p-10 text-center text-sm text-[#465148]">
                    No patient enquiries received yet.
                  </div>
                ) : (
                  dashboard.enquiries.map((enq) => (
                    <div key={enq.id} className="p-5 flex flex-col sm:flex-row justify-between gap-4">
                      <div>
                        <div className="flex items-center gap-2 text-xs text-[#465148] mb-1">
                          <span className="font-semibold text-[#1C241E]">{enq.full_name}</span>
                          <span>·</span>
                          <span className="tabular-nums">{enq.phone}</span>
                          {enq.email && (
                            <>
                              <span>·</span>
                              <span>{enq.email}</span>
                            </>
                          )}
                        </div>
                        <p className="text-sm text-[#1C241E]">{enq.message}</p>
                      </div>
                      <div className="shrink-0">
                        {enq.status === 'new' ? (
                          <button
                            type="button"
                            onClick={() => markEnquiryReplied(enq.id)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#14532D] text-white rounded-md cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Mark Replied</span>
                          </button>
                        ) : (
                          <span className="text-xs font-medium text-[#16A34A]">Replied</span>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </>
        )}
      </main>

      {/* Admin View & Edit Appointment Modal */}
      {editingAppt && dashboard && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Manage appointment ${editingAppt.booking_ref}`}
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4 overflow-y-auto"
        >
          <form
            onSubmit={submitEditAppointment}
            className="bg-white rounded-2xl border border-[#1C241E]/15 max-w-xl w-full p-6 space-y-5 my-8"
          >
            <div className="flex items-start justify-between gap-4 pb-3 border-b border-[#1C241E]/10">
              <div>
                <div className="font-mono text-xs text-[#14532D]">{editingAppt.booking_ref}</div>
                <h3 className="text-lg font-semibold text-[#1C241E]">
                  View &amp; Edit Appointment
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingAppt(null)}
                aria-label="Close modal"
                className="p-1 rounded-md hover:bg-[#FAF8F5] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="adm-edit-name" className="block text-xs font-medium text-[#465148] mb-1">
                  Patient Full Name
                </label>
                <input
                  id="adm-edit-name"
                  type="text"
                  required
                  minLength={2}
                  value={editForm.customerName}
                  onChange={(e) => setEditForm((f) => ({ ...f, customerName: e.target.value }))}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[#1C241E]/20"
                />
              </div>

              <div>
                <label htmlFor="adm-edit-phone" className="block text-xs font-medium text-[#465148] mb-1">
                  Mobile Number
                </label>
                <input
                  id="adm-edit-phone"
                  type="tel"
                  required
                  value={editForm.customerPhone}
                  onChange={(e) => setEditForm((f) => ({ ...f, customerPhone: e.target.value }))}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[#1C241E]/20 tabular-nums"
                />
              </div>

              <div>
                <label htmlFor="adm-edit-email" className="block text-xs font-medium text-[#465148] mb-1">
                  Email (Optional)
                </label>
                <input
                  id="adm-edit-email"
                  type="email"
                  value={editForm.customerEmail}
                  onChange={(e) => setEditForm((f) => ({ ...f, customerEmail: e.target.value }))}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[#1C241E]/20"
                />
              </div>

              <div>
                <label htmlFor="adm-edit-status" className="block text-xs font-medium text-[#465148] mb-1">
                  Status
                </label>
                <select
                  id="adm-edit-status"
                  value={editForm.status}
                  onChange={(e) =>
                    setEditForm((f) => ({ ...f, status: e.target.value as AppointmentStatus }))
                  }
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[#1C241E]/20 bg-white"
                >
                  <option value="pending">Pending</option>
                  <option value="confirmed">Confirmed</option>
                  <option value="completed">Completed</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>

              <div>
                <label htmlFor="adm-edit-service" className="block text-xs font-medium text-[#465148] mb-1">
                  Consultation Service
                </label>
                <select
                  id="adm-edit-service"
                  value={editForm.serviceId}
                  onChange={(e) =>
                    setEditForm((f) => ({ ...f, serviceId: Number(e.target.value) }))
                  }
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[#1C241E]/20 bg-white"
                >
                  {dashboard.services.map((svc) => (
                    <option key={svc.id} value={svc.id}>
                      {svc.name} ({svc.duration_minutes} min)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="adm-edit-date" className="block text-xs font-medium text-[#465148] mb-1">
                  Appointment Date
                </label>
                <input
                  id="adm-edit-date"
                  type="date"
                  value={editForm.appointmentDate}
                  onChange={(e) =>
                    setEditForm((f) => ({ ...f, appointmentDate: e.target.value }))
                  }
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[#1C241E]/20 tabular-nums"
                />
              </div>
            </div>

            <div>
              <div className="text-xs font-medium text-[#465148] mb-1.5">
                Time Slot ({editForm.startTime ? formatTime12h(editForm.startTime) : 'Select a slot'})
              </div>
              {editSlots.length === 0 ? (
                <div className="text-xs text-[#465148]">No open slots on this date.</div>
              ) : (
                <div className="flex flex-wrap gap-2 max-h-36 overflow-y-auto p-1">
                  {editSlots.map((slot) => (
                    <button
                      key={slot.time}
                      type="button"
                      onClick={() => setEditForm((f) => ({ ...f, startTime: slot.time }))}
                      className={`px-3 py-1.5 text-xs rounded-md border tabular-nums cursor-pointer ${
                        editForm.startTime === slot.time
                          ? 'bg-[#14532D] text-white border-[#14532D]'
                          : 'bg-white text-[#1C241E] border-[#1C241E]/20 hover:border-[#14532D]'
                      }`}
                    >
                      {slot.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div>
              <label htmlFor="adm-edit-notes" className="block text-xs font-medium text-[#465148] mb-1">
                Notes
              </label>
              <textarea
                id="adm-edit-notes"
                rows={2}
                value={editForm.notes}
                onChange={(e) => setEditForm((f) => ({ ...f, notes: e.target.value }))}
                placeholder="Clinical or scheduling notes"
                className="w-full px-3 py-2 text-sm rounded-lg border border-[#1C241E]/20"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#1C241E]/10">
              <div>
                {confirmDeleteId === editingAppt.id ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => deleteAppointment(editingAppt.id, editingAppt.booking_ref)}
                      className="px-3 py-1.5 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-md cursor-pointer"
                    >
                      Confirm Delete
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="px-2.5 py-1.5 text-xs text-[#465148] cursor-pointer"
                    >
                      Keep
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(editingAppt.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-700 border border-red-200 rounded-md hover:bg-red-50 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Delete</span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setEditingAppt(null)}
                  className="px-4 py-2 text-xs font-medium text-[#465148] cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={editSaving || (!editForm.startTime && editForm.status !== 'cancelled')}
                  className="px-5 py-2 text-xs font-semibold text-white bg-[#14532D] hover:bg-[#114224] disabled:opacity-50 rounded-lg cursor-pointer"
                >
                  {editSaving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
