export type Role = 'admin' | 'user';
export type BookingStatus = 'angefragt' | 'vorlaeufig' | 'bestaetigt' | 'storniert';
export type HistoryAction = 'erstellt' | 'geaendert' | 'storniert' | 'geloescht';
export type DeliveryStatus = 'ausstehend' | 'gesendet' | 'fehlgeschlagen';

export interface Profile {
  id: string;
  username: string;
  first_name: string;
  last_name: string;
  role: Role;
  active: boolean;
  created_at?: string;
  last_sign_in_at?: string | null;
}

export interface Booking {
  id: string;
  title: string;
  arrival: string;
  departure: string;
  guest_first_name: string;
  guest_last_name: string;
  guest_full_name: string;
  notes: string | null;
  status: BookingStatus | null;
  color: string;
  sequence: number;
  created_by: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface BookingInput {
  title: string;
  arrival: string;
  departure: string;
  guest_first_name: string;
  guest_last_name: string;
  notes: string | null;
  status: BookingStatus | null;
  color: string;
}

export interface AppSettings {
  id: number;
  apartment_name: string;
  users_can_edit_all: boolean;
  users_can_notify: boolean;
  users_can_add_manual_emails: boolean;
  max_manual_emails: number;
  notify_on_create: boolean;
  notify_on_update: boolean;
  notify_on_delete: boolean;
  attach_ics_default: boolean;
  email_enabled: boolean;
  email_from_name: string;
  email_reply_to: string | null;
  email_subject_prefix: string | null;
  app_url: string | null;
  daily_email_limit_per_user: number;
  session_timeout_minutes: number;
  updated_at: string;
}

export interface SelectableRecipient {
  id: string;
  label: string;
  description: string | null;
  is_default: boolean;
}

export interface EmailRecipient extends SelectableRecipient {
  email: string;
  active: boolean;
  sort_order: number;
}

export interface NotificationPrefs {
  user_id: string;
  notify_on_create: boolean | null;
  notify_on_update: boolean | null;
  notify_on_delete: boolean | null;
  attach_ics: boolean | null;
  preselected_recipient_ids: string[];
}

export interface HistoryEntry {
  id: string;
  booking_id: string;
  action: HistoryAction;
  actor_id: string | null;
  actor_name: string;
  old_data: Partial<Booking> | null;
  new_data: Partial<Booking> | null;
  changes: { field: string; label: string; old: unknown; new: unknown }[];
  created_at: string;
}

export interface EmailLogEntry {
  id: string;
  booking_id: string | null;
  history_id: string | null;
  delivery_id: string | null;
  recipient_email: string;
  subject: string;
  event: HistoryAction;
  status: DeliveryStatus;
  error_message: string | null;
  provider: string;
  sent_at: string;
}

export interface NotificationRequest {
  recipientIds: string[];
  manualEmails: string[];
  attachIcs: boolean;
}

export interface NotificationResult {
  sent: number;
  failed: number;
  results: { label: string; status: DeliveryStatus; error?: string }[];
}
