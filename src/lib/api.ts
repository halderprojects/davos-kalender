import { FunctionsHttpError, FunctionsFetchError, type PostgrestError } from '@supabase/supabase-js';
import { supabase } from './supabase';
import type {
  AppSettings,
  Booking,
  BookingInput,
  EmailLogEntry,
  EmailRecipient,
  HistoryEntry,
  NotificationPrefs,
  NotificationRequest,
  NotificationResult,
  Profile,
  SelectableRecipient,
} from './types';

/** Verständliche deutsche Fehlermeldungen statt technischer Texte. */
export function friendlyError(err: unknown): string {
  if (!err) return 'Unbekannter Fehler.';
  const e = err as Partial<PostgrestError> & { message?: string; status?: number };
  const msg = e.message ?? String(err);
  if (typeof navigator !== 'undefined' && !navigator.onLine) return 'Keine Internetverbindung. Bitte Verbindung prüfen und erneut versuchen.';
  if (/Failed to fetch|NetworkError|Load failed|fetch failed/i.test(msg)) return 'Der Server ist nicht erreichbar. Bitte Verbindung prüfen und erneut versuchen.';
  if (/JWT expired|invalid JWT|refresh_token/i.test(msg)) return 'Deine Sitzung ist abgelaufen. Bitte melde dich erneut an.';
  if (e.code === '42501' || /permission denied|row-level security/i.test(msg)) {
    return /Aufenthalt wurde nicht gefunden/.test(msg) ? msg : 'Dafür fehlt dir die Berechtigung.';
  }
  if (e.code === '23514' || e.code === 'P0001') return msg.replace(/^.*?:\s(?=Bitte|Das|Der|Die)/, '');
  if (e.code === '23505') return 'Dieser Eintrag existiert bereits.';
  return msg;
}

function check<T>(res: { data: T | null; error: PostgrestError | null }): T {
  if (res.error) throw new Error(friendlyError(res.error));
  return res.data as T;
}

async function invoke<T>(fn: string, body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke(fn, { body });
  if (error) {
    if (error instanceof FunctionsHttpError) {
      const payload = await error.context.json().catch(() => null);
      throw new Error(payload?.error ?? 'Der Server hat die Anfrage abgelehnt.');
    }
    if (error instanceof FunctionsFetchError) throw new Error('Der Server ist nicht erreichbar. Bitte Verbindung prüfen.');
    throw new Error(friendlyError(error));
  }
  return data as T;
}

// ---------- Profile & Einstellungen ----------
export async function fetchOwnProfile(userId: string): Promise<Profile | null> {
  return check(await supabase.from('profiles').select('*').eq('id', userId).maybeSingle());
}
export async function fetchProfiles(): Promise<Profile[]> {
  return check(await supabase.from('profiles').select('id, username, first_name, last_name, role, active').order('last_name'));
}
export async function fetchSettings(): Promise<AppSettings> {
  return check(await supabase.from('app_settings').select('*').eq('id', 1).single());
}
export async function updateSettings(patch: Partial<AppSettings>): Promise<AppSettings> {
  const { id: _id, updated_at: _u, ...rest } = patch;
  return check(await supabase.from('app_settings').update(rest).eq('id', 1).select().single());
}
export async function fetchPrefs(userId: string): Promise<NotificationPrefs | null> {
  return check(await supabase.from('notification_preferences').select('*').eq('user_id', userId).maybeSingle());
}
export async function savePrefs(prefs: NotificationPrefs): Promise<void> {
  check(await supabase.from('notification_preferences').upsert(prefs, { onConflict: 'user_id' }));
}

// ---------- Aufenthalte ----------
export async function fetchBookings(): Promise<Booking[]> {
  return check(await supabase.from('bookings').select('*').order('arrival', { ascending: true }));
}

type RpcResult = { booking: Booking; history_id: string | null };

function rpcArgs(b: BookingInput) {
  return {
    p_title: b.title,
    p_arrival: b.arrival,
    p_departure: b.departure,
    p_first_name: b.guest_first_name,
    p_last_name: b.guest_last_name,
    p_notes: b.notes,
    p_status: b.status,
    p_color: b.color,
  };
}

export async function createBooking(b: BookingInput): Promise<RpcResult> {
  return check(await supabase.rpc('create_booking', rpcArgs(b)));
}
export async function updateBooking(id: string, b: BookingInput): Promise<RpcResult> {
  return check(await supabase.rpc('update_booking', { p_id: id, ...rpcArgs(b) }));
}
export async function deleteBooking(id: string): Promise<{ id: string; history_id: string | null }> {
  return check(await supabase.rpc('delete_booking', { p_id: id }));
}
export async function findOverlaps(arrival: string, departure: string, excludeId?: string | null) {
  return check(
    await supabase.rpc('find_overlapping_bookings', { p_arrival: arrival, p_departure: departure, p_exclude: excludeId ?? null }),
  ) as { id: string; title: string; guest_full_name: string; arrival: string; departure: string; status: string | null }[];
}

// ---------- E-Mail ----------
export async function fetchSelectableRecipients(): Promise<SelectableRecipient[]> {
  return check(await supabase.rpc('list_selectable_recipients'));
}
export async function sendNotification(historyId: string, req: NotificationRequest): Promise<NotificationResult> {
  return invoke('send-notification', {
    action: 'send',
    history_id: historyId,
    recipient_ids: req.recipientIds,
    manual_emails: req.manualEmails,
    attach_ics: req.attachIcs,
  });
}
export async function retryDelivery(deliveryId: string): Promise<NotificationResult> {
  return invoke('send-notification', { action: 'retry', delivery_id: deliveryId });
}
export async function sendTestMail(email: string): Promise<void> {
  await invoke('send-notification', { action: 'test', email });
}

// ---------- Administration ----------
export async function fetchRecipients(): Promise<EmailRecipient[]> {
  return check(await supabase.from('email_recipients').select('*').order('sort_order').order('label'));
}
export async function saveRecipient(r: Partial<EmailRecipient>): Promise<void> {
  const payload = {
    label: r.label,
    email: r.email,
    description: r.description ?? null,
    active: r.active ?? true,
    is_default: r.is_default ?? false,
    sort_order: r.sort_order ?? 100,
  };
  if (r.id) check(await supabase.from('email_recipients').update(payload).eq('id', r.id));
  else check(await supabase.from('email_recipients').insert(payload));
}
export async function deleteRecipient(id: string): Promise<void> {
  check(await supabase.from('email_recipients').delete().eq('id', id));
}
export async function fetchHistory(limit = 300): Promise<HistoryEntry[]> {
  return check(await supabase.from('booking_history').select('*').order('created_at', { ascending: false }).limit(limit));
}
export async function fetchEmailLog(limit = 300): Promise<EmailLogEntry[]> {
  return check(await supabase.from('email_log').select('*').order('sent_at', { ascending: false }).limit(limit));
}
export async function fetchDeliveries(ids: string[]) {
  if (!ids.length) return [];
  return check(await supabase.from('booking_email_recipients').select('id, status, history_id').in('id', ids)) as {
    id: string;
    status: string;
    history_id: string;
  }[];
}

export const adminUsers = {
  list: () => invoke<{ users: Profile[] }>('admin-users', { action: 'list' }),
  create: (u: { username: string; password: string; first_name: string; last_name: string; role: string }) =>
    invoke('admin-users', { action: 'create', ...u }),
  update: (u: { id: string; first_name: string; last_name: string; role: string }) => invoke('admin-users', { action: 'update', ...u }),
  setActive: (id: string, active: boolean) => invoke('admin-users', { action: 'set_active', id, active }),
  resetPassword: (id: string, password: string) => invoke('admin-users', { action: 'reset_password', id, password }),
  remove: (id: string) => invoke('admin-users', { action: 'delete', id }),
};
