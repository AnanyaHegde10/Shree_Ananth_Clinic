import type { AppointmentRecord, AppointmentStatus } from '../types.ts';

export interface SupabaseConfig {
  baseUrl: string;
  apiKey: string;
  isPublishableKey: boolean;
}

export interface SupabaseAppointmentRow {
  booking_ref: string;
  service_id: number;
  service_name: string;
  duration_minutes: number;
  appointment_date: string;
  start_time: string;
  end_time: string;
  status: AppointmentStatus;
  customer_name: string;
  customer_phone: string;
  customer_email: string;
  notes: string;
  created_at?: string;
  updated_at?: string;
}

export interface SupabaseEnquiryRow {
  id?: number;
  full_name: string;
  phone: string;
  email: string;
  message: string;
  status: 'new' | 'replied';
  created_at?: string;
}

const PRIVATE_OR_LOCAL_HOST =
  /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|0\.0\.0\.0|\[::1?\])/i;

export function parseSupabaseUrl(rawUrl: string | undefined, rawProjectId?: string): string | null {
  const candidate = rawUrl?.trim();
  const projectRef = rawProjectId?.trim();

  let target = candidate || '';
  if (!target && projectRef && /^[a-z0-9-]{6,64}$/i.test(projectRef)) {
    target = `https://${projectRef}.supabase.co`;
  }
  if (!target) return null;

  try {
    const parsed = new URL(target);
    if (parsed.protocol !== 'https:') return null;
    if (!parsed.hostname || PRIVATE_OR_LOCAL_HOST.test(parsed.hostname)) return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

export function getSupabaseConfigFromEnv(env: NodeJS.ProcessEnv = process.env): SupabaseConfig | null {
  const baseUrl = parseSupabaseUrl(env.SUPABASE_URL, env.SUPABASE_PROJECT_ID);
  const apiKey = (
    env.SUPABASE_SERVICE_ROLE_KEY ||
    env.SUPABASE_API_KEY ||
    env.SUPABASE_KEY ||
    env.SUPABASE_PUBLISHABLE_KEY ||
    env.SUPABASE_ANON_KEY ||
    ''
  ).trim();
  if (!baseUrl || !apiKey) {
    return null;
  }
  const isPublishableKey = apiKey.startsWith('sb_publishable_');
  return { baseUrl, apiKey, isPublishableKey };
}

function buildSupabaseHeaders(apiKey: string, prefer?: string): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    apikey: apiKey,
  };
  if (prefer) {
    headers.Prefer = prefer;
  }
  if (apiKey.startsWith('eyJ')) {
    headers.Authorization = `Bearer ${apiKey}`;
  }
  return headers;
}

export function mapAppointmentToSupabaseRow(appointment: AppointmentRecord): SupabaseAppointmentRow {
  return {
    booking_ref: appointment.booking_ref,
    service_id: appointment.service_id,
    service_name: appointment.service_name,
    duration_minutes: appointment.duration_minutes,
    appointment_date: appointment.appointment_date,
    start_time: appointment.start_time,
    end_time: appointment.end_time,
    status: appointment.status,
    customer_name: appointment.customer_name,
    customer_phone: appointment.customer_phone,
    customer_email: appointment.customer_email || '',
    notes: appointment.notes || '',
    updated_at: new Date().toISOString(),
  };
}

export async function fetchAppointmentsFromSupabase(
  fetchImpl: typeof fetch = fetch,
  env: NodeJS.ProcessEnv = process.env,
): Promise<SupabaseAppointmentRow[] | null> {
  const config = getSupabaseConfigFromEnv(env);
  if (!config) return null;

  const endpoint = `${config.baseUrl}/rest/v1/appointments?select=*&order=appointment_date.desc,start_time.desc`;
  try {
    const response = await fetchImpl(endpoint, {
      method: 'GET',
      headers: buildSupabaseHeaders(config.apiKey),
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) {
      console.error(`Supabase appointments fetch returned HTTP ${response.status}`);
      return null;
    }
    const rows = (await response.json()) as unknown;
    return Array.isArray(rows) ? (rows as SupabaseAppointmentRow[]) : null;
  } catch (err) {
    console.error('Supabase appointments fetch failed:', err instanceof Error ? err.message : 'network_error');
    return null;
  }
}

export async function fetchEnquiriesFromSupabase(
  fetchImpl: typeof fetch = fetch,
  env: NodeJS.ProcessEnv = process.env,
): Promise<SupabaseEnquiryRow[] | null> {
  const config = getSupabaseConfigFromEnv(env);
  if (!config) return null;

  const endpoint = `${config.baseUrl}/rest/v1/enquiries?select=*&order=created_at.desc`;
  try {
    const response = await fetchImpl(endpoint, {
      method: 'GET',
      headers: buildSupabaseHeaders(config.apiKey),
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) {
      console.error(`Supabase enquiries fetch returned HTTP ${response.status}`);
      return null;
    }
    const rows = (await response.json()) as unknown;
    return Array.isArray(rows) ? (rows as SupabaseEnquiryRow[]) : null;
  } catch (err) {
    console.error('Supabase enquiries fetch failed:', err instanceof Error ? err.message : 'network_error');
    return null;
  }
}

export async function syncAppointmentToSupabase(
  appointment: AppointmentRecord | undefined,
  mode: 'insert' | 'upsert' = 'upsert',
  fetchImpl: typeof fetch = fetch,
  env: NodeJS.ProcessEnv = process.env,
): Promise<{ synced: boolean; reason?: string }> {
  if (!appointment) return { synced: false, reason: 'missing_appointment' };
  const config = getSupabaseConfigFromEnv(env);
  if (!config) return { synced: false, reason: 'not_configured' };

  const isPatchWithPublishableKey = mode === 'upsert' && config.isPublishableKey;
  const endpoint = isPatchWithPublishableKey
    ? `${config.baseUrl}/rest/v1/appointments?booking_ref=eq.${encodeURIComponent(appointment.booking_ref)}`
    : mode === 'insert'
      ? `${config.baseUrl}/rest/v1/appointments`
      : `${config.baseUrl}/rest/v1/appointments?on_conflict=booking_ref`;

  const method = isPatchWithPublishableKey ? 'PATCH' : 'POST';
  const prefer =
    isPatchWithPublishableKey || mode === 'insert'
      ? 'return=minimal'
      : 'resolution=merge-duplicates,return=minimal';

  try {
    const response = await fetchImpl(endpoint, {
      method,
      headers: buildSupabaseHeaders(config.apiKey, prefer),
      body: JSON.stringify(mapAppointmentToSupabaseRow(appointment)),
      signal: AbortSignal.timeout(5000),
    });

    if (!response.ok) {
      console.error(`Supabase appointment sync returned HTTP ${response.status}`);
      return { synced: false, reason: `http_${response.status}` };
    }
    return { synced: true };
  } catch (err) {
    console.error('Supabase appointment sync failed:', err instanceof Error ? err.message : 'network_error');
    return { synced: false, reason: 'network_error' };
  }
}

export async function deleteAppointmentFromSupabase(
  bookingRef: string,
  fetchImpl: typeof fetch = fetch,
  env: NodeJS.ProcessEnv = process.env,
): Promise<{ synced: boolean; reason?: string }> {
  const cleanRef = bookingRef.trim();
  if (!cleanRef) return { synced: false, reason: 'missing_ref' };
  const config = getSupabaseConfigFromEnv(env);
  if (!config) return { synced: false, reason: 'not_configured' };

  const endpoint = `${config.baseUrl}/rest/v1/appointments?booking_ref=eq.${encodeURIComponent(cleanRef)}`;
  try {
    const response = await fetchImpl(endpoint, {
      method: 'DELETE',
      headers: buildSupabaseHeaders(config.apiKey, 'return=minimal'),
      signal: AbortSignal.timeout(5000),
    });

    if (!response.ok) {
      console.error(`Supabase appointment delete returned HTTP ${response.status}`);
      return { synced: false, reason: `http_${response.status}` };
    }
    return { synced: true };
  } catch (err) {
    console.error('Supabase appointment delete failed:', err instanceof Error ? err.message : 'network_error');
    return { synced: false, reason: 'network_error' };
  }
}

export async function syncEnquiryToSupabase(
  enquiry: { full_name: string; phone: string; email: string; message: string },
  fetchImpl: typeof fetch = fetch,
  env: NodeJS.ProcessEnv = process.env,
): Promise<{ synced: boolean; reason?: string }> {
  const config = getSupabaseConfigFromEnv(env);
  if (!config) return { synced: false, reason: 'not_configured' };

  const endpoint = `${config.baseUrl}/rest/v1/enquiries`;
  try {
    const response = await fetchImpl(endpoint, {
      method: 'POST',
      headers: buildSupabaseHeaders(config.apiKey, 'return=minimal'),
      body: JSON.stringify({
        full_name: enquiry.full_name,
        phone: enquiry.phone,
        email: enquiry.email || '',
        message: enquiry.message,
        status: 'new',
      }),
      signal: AbortSignal.timeout(5000),
    });

    if (!response.ok) {
      console.error(`Supabase enquiry sync returned HTTP ${response.status}`);
      return { synced: false, reason: `http_${response.status}` };
    }
    return { synced: true };
  } catch (err) {
    console.error('Supabase enquiry sync failed:', err instanceof Error ? err.message : 'network_error');
    return { synced: false, reason: 'network_error' };
  }
}
