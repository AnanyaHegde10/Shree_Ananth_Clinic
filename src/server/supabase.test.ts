import assert from 'node:assert/strict';
import test from 'node:test';
import {
  deleteAppointmentFromSupabase,
  fetchAppointmentsFromSupabase,
  getSupabaseConfigFromEnv,
  mapAppointmentToSupabaseRow,
  parseSupabaseUrl,
  syncAppointmentToSupabase,
} from './supabase.ts';

const baseAppointment = {
  id: 7,
  booking_ref: 'SAC-AB12CD',
  service_id: 2,
  service_name: 'Fever & Seasonal Illness Treatment',
  duration_minutes: 20,
  price_inr: null,
  price_label: 'Consultation fee at clinic',
  customer_id: 3,
  customer_name: 'Rohan Kulkarni',
  customer_phone: '9886012345',
  customer_email: 'rohan@example.com',
  appointment_date: '2026-12-20',
  start_time: '11:00',
  end_time: '11:20',
  status: 'confirmed' as const,
  notes: 'High fever since yesterday',
  created_at: '2026-12-18T00:00:00Z',
  updated_at: '2026-12-18T00:00:00Z',
};

test('validates Supabase URLs and rejects insecure or loopback targets', () => {
  assert.equal(parseSupabaseUrl('https://abcdefghijklmnopqrst.supabase.co/'), 'https://abcdefghijklmnopqrst.supabase.co');
  assert.equal(parseSupabaseUrl(undefined, 'abcdefghijklmnopqrst'), 'https://abcdefghijklmnopqrst.supabase.co');
  assert.equal(parseSupabaseUrl('http://abcdefghijklmnopqrst.supabase.co'), null);
  assert.equal(parseSupabaseUrl('https://127.0.0.1:8080'), null);
  assert.equal(parseSupabaseUrl('https://localhost'), null);
});

test('returns not_configured cleanly when env vars are missing', async () => {
  assert.equal(getSupabaseConfigFromEnv({} as NodeJS.ProcessEnv), null);
  const res = await syncAppointmentToSupabase(
    baseAppointment,
    'insert',
    fetch,
    {} as NodeJS.ProcessEnv,
  );
  assert.deepEqual(res, { synced: false, reason: 'not_configured' });
});

test('supports SUPABASE_PROJECT_ID / SUPABASE_URL + SUPABASE_KEY for inserts and PATCH updates', async () => {
  let capturedUrl = '';
  let capturedMethod = '';
  let capturedHeaders: Record<string, string> = {};

  const mockFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    capturedUrl = String(input);
    capturedMethod = String(init?.method || 'GET');
    capturedHeaders = (init?.headers as Record<string, string>) || {};
    return new Response(null, { status: 201 });
  }) as typeof fetch;

  const result = await syncAppointmentToSupabase(baseAppointment, 'insert', mockFetch, {
    SUPABASE_PROJECT_ID: 'abcdefghijklmnopqrst',
    SUPABASE_KEY: 'sb_publishable_example_placeholder',
  } as unknown as NodeJS.ProcessEnv);

  assert.deepEqual(result, { synced: true });
  assert.equal(capturedMethod, 'POST');
  assert.equal(capturedUrl, 'https://abcdefghijklmnopqrst.supabase.co/rest/v1/appointments');
  assert.equal(capturedHeaders.Prefer, 'return=minimal');
  assert.equal(capturedHeaders.Authorization, undefined);

  const patchResult = await syncAppointmentToSupabase(baseAppointment, 'upsert', mockFetch, {
    SUPABASE_URL: 'https://abcdefghijklmnopqrst.supabase.co',
    SUPABASE_KEY: 'sb_publishable_example_placeholder',
  } as unknown as NodeJS.ProcessEnv);

  assert.deepEqual(patchResult, { synced: true });
  assert.equal(capturedMethod, 'PATCH');
  assert.equal(
    capturedUrl,
    'https://abcdefghijklmnopqrst.supabase.co/rest/v1/appointments?booking_ref=eq.SAC-AB12CD',
  );
});

test('posts upsert payload with JWT Authorization Bearer for secret/service_role keys', async () => {
  let capturedUrl = '';
  let capturedHeaders: Record<string, string> = {};
  let capturedBody = '';

  const mockFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    capturedUrl = String(input);
    capturedHeaders = (init?.headers as Record<string, string>) || {};
    capturedBody = String(init?.body || '');
    return new Response(null, { status: 201 });
  }) as typeof fetch;

  const result = await syncAppointmentToSupabase(baseAppointment, 'upsert', mockFetch, {
    SUPABASE_URL: 'https://abcdefghijklmnopqrst.supabase.co',
    SUPABASE_SERVICE_ROLE_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.placeholder',
  } as unknown as NodeJS.ProcessEnv);

  assert.deepEqual(result, { synced: true });
  assert.equal(
    capturedUrl,
    'https://abcdefghijklmnopqrst.supabase.co/rest/v1/appointments?on_conflict=booking_ref',
  );
  assert.equal(capturedHeaders.Prefer, 'resolution=merge-duplicates,return=minimal');
  assert.ok(capturedHeaders.Authorization?.startsWith('Bearer eyJ'));
  const parsed = JSON.parse(capturedBody);
  assert.equal(parsed.booking_ref, mapAppointmentToSupabaseRow(baseAppointment).booking_ref);
});

test('fetches appointments list and deletes by booking_ref from Supabase', async () => {
  let capturedMethod = '';
  let capturedUrl = '';
  const mockFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    capturedUrl = String(input);
    capturedMethod = String(init?.method || 'GET');
    if (capturedMethod === 'GET') {
      return new Response(JSON.stringify([mapAppointmentToSupabaseRow(baseAppointment)]), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return new Response(null, { status: 204 });
  }) as typeof fetch;

  const env = {
    SUPABASE_URL: 'https://abcdefghijklmnopqrst.supabase.co',
    SUPABASE_KEY: 'sb_publishable_example_placeholder',
  } as unknown as NodeJS.ProcessEnv;

  const rows = await fetchAppointmentsFromSupabase(mockFetch, env);
  assert.equal(rows?.length, 1);
  assert.equal(rows?.[0].booking_ref, 'SAC-AB12CD');

  const del = await deleteAppointmentFromSupabase('SAC-AB12CD', mockFetch, env);
  assert.deepEqual(del, { synced: true });
  assert.equal(capturedMethod, 'DELETE');
  assert.equal(
    capturedUrl,
    'https://abcdefghijklmnopqrst.supabase.co/rest/v1/appointments?booking_ref=eq.SAC-AB12CD',
  );
});
