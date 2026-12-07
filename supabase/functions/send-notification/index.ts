/**
 * Edge Function "send-notification": E-Mail-Benachrichtigungen zu Aufenthalten.
 *
 * Aktionen:
 *   send   { history_id, recipient_ids[], manual_emails[], attach_ics }  – nach Erstellen/Ändern/Löschen
 *   retry  { delivery_id }                                               – fehlgeschlagenen Versand wiederholen (Admin)
 *   test   { email }                                                     – Testmail zur Konfigurationsprüfung (Admin)
 *
 * Missbrauchsschutz:
 *   - Nur angemeldete, aktive Benutzer. Inhalte werden AUSSCHLIESSLICH serverseitig aus der
 *     Datenbank (Änderungsverlauf) erzeugt – der Browser kann keinen eigenen Text einschleusen.
 *   - Normale Benutzer dürfen nur für ihre eigenen, frischen Aktionen (≤ 30 Min.) einmalig senden.
 *   - Gespeicherte Empfänger werden per ID ausgewählt; ihre Adressen verlassen den Server nie.
 *   - Manuelle Adressen nur, wenn vom Admin freigegeben, begrenzt in der Anzahl.
 *   - Tageslimit pro Benutzer.
 */
import { admin, type Caller, HttpError, json, requireAdmin, requireCaller, serve, str } from '../_shared/server.ts';
import { getMailProvider, type MailProvider, senderAddress } from '../_shared/mail.ts';
import { isValidEmail } from '../_shared/shared/names.ts';
import { buildIcs, icsFileName, type IcsBooking } from '../_shared/shared/ics.ts';
import { type MailBooking, type NotificationEvent, renderNotification } from '../_shared/shared/emailTemplates.ts';

interface Settings {
  apartment_name: string;
  users_can_notify: boolean;
  users_can_add_manual_emails: boolean;
  max_manual_emails: number;
  email_enabled: boolean;
  email_from_name: string;
  email_reply_to: string | null;
  email_subject_prefix: string | null;
  app_url: string | null;
  daily_email_limit_per_user: number;
}

interface HistoryRow {
  id: string;
  booking_id: string;
  action: NotificationEvent;
  actor_id: string | null;
  actor_name: string;
  old_data: Record<string, unknown> | null;
  new_data: Record<string, unknown> | null;
  created_at: string;
}

interface Delivery {
  id: string;
  email: string;
  label: string;
}

const MAX_RECIPIENTS = 30;
const FRESH_MINUTES = 30;

async function loadSettings(): Promise<Settings> {
  const { data, error } = await admin().from('app_settings').select('*').eq('id', 1).single();
  if (error || !data) throw new HttpError(500, 'Einstellungen konnten nicht geladen werden.');
  return data as Settings;
}

async function loadHistory(id: string): Promise<HistoryRow> {
  const { data, error } = await admin().from('booking_history').select('*').eq('id', id).maybeSingle();
  if (error || !data) throw new HttpError(404, 'Der zugehörige Eintrag im Änderungsverlauf wurde nicht gefunden.');
  return data as HistoryRow;
}

function snapshotToBooking(s: Record<string, unknown>): MailBooking & IcsBooking {
  return {
    id: String(s.id),
    title: String(s.title ?? ''),
    arrival: String(s.arrival),
    departure: String(s.departure),
    guest_first_name: String(s.guest_first_name ?? ''),
    guest_last_name: String(s.guest_last_name ?? ''),
    notes: (s.notes as string | null) ?? null,
    status: (s.status as string | null) ?? null,
    sequence: Number(s.sequence ?? 0),
    created_at: (s.created_at as string | null) ?? null,
    updated_at: (s.updated_at as string | null) ?? null,
  };
}

function buildMail(history: HistoryRow, settings: Settings, attachIcs: boolean) {
  const current = history.new_data ?? history.old_data;
  if (!current) throw new HttpError(500, 'Verlaufseintrag ohne Daten.');
  const booking = snapshotToBooking(current);
  const previous = history.old_data && history.new_data ? snapshotToBooking(history.old_data) : null;
  const rendered = renderNotification({
    event: history.action,
    booking,
    previous,
    actorName: history.actor_name,
    apartmentName: settings.apartment_name,
    appUrl: settings.app_url,
    subjectPrefix: settings.email_subject_prefix,
    icsAttached: attachIcs,
  });
  const attachments = attachIcs
    ? [{
        filename: icsFileName(booking),
        content: buildIcs(booking, { apartmentName: settings.apartment_name, cancelled: history.action === 'geloescht' }),
        contentType: 'text/calendar; charset=utf-8; method=PUBLISH',
      }]
    : [];
  return { ...rendered, attachments };
}

async function deliver(
  provider: MailProvider,
  settings: Settings,
  history: HistoryRow,
  deliveries: Delivery[],
  attachIcs: boolean,
  caller: Caller,
) {
  const db = admin();
  const mail = buildMail(history, settings, attachIcs);
  const from = senderAddress(settings.email_from_name);
  const results: { id: string; label: string; status: 'gesendet' | 'fehlgeschlagen'; error?: string }[] = [];

  for (const d of deliveries) {
    const res = await provider.send({
      from,
      to: d.email,
      replyTo: settings.email_reply_to,
      subject: mail.subject,
      html: mail.html,
      text: mail.text,
      attachments: mail.attachments,
    });
    const status = res.ok ? 'gesendet' : 'fehlgeschlagen';
    const { data: cur } = await db.from('booking_email_recipients').select('attempts').eq('id', d.id).single();
    await db
      .from('booking_email_recipients')
      .update({ status, attempts: (cur?.attempts ?? 0) + 1, last_attempt_at: new Date().toISOString(), last_error: res.error ?? null })
      .eq('id', d.id);
    await db.from('email_log').insert({
      booking_id: history.action === 'geloescht' ? null : history.booking_id,
      history_id: history.id,
      delivery_id: d.id,
      recipient_email: d.email,
      subject: mail.subject,
      event: history.action,
      status,
      error_message: res.error ?? null,
      provider: provider.name,
      provider_message_id: res.id ?? null,
      triggered_by: caller.id,
    });
    results.push({ id: d.id, label: d.label, status, error: res.error });
    await new Promise((r) => setTimeout(r, 150)); // Rate-Limit des Anbieters schonen
  }
  return results;
}

serve(async (req, body) => {
  const caller = await requireCaller(req);
  const action = str(body, 'action');
  const db = admin();
  const settings = await loadSettings();

  if (!settings.email_enabled) {
    throw new HttpError(409, 'Der E-Mail-Versand ist vom Administrator deaktiviert. Der Aufenthalt wurde trotzdem gespeichert.');
  }

  let provider: MailProvider;
  try {
    provider = getMailProvider();
  } catch (e) {
    throw new HttpError(500, `E-Mail-Versand ist nicht eingerichtet: ${(e as Error).message}`);
  }

  // Gelegentlich alte Protokolle bereinigen (Datensparsamkeit)
  if (Math.random() < 0.05) await db.rpc('purge_old_email_logs', { p_days: 365 });

  if (action === 'test') {
    requireAdmin(caller);
    const email = str(body, 'email').trim().toLowerCase();
    if (!isValidEmail(email)) throw new HttpError(400, 'Ungültige E-Mail-Adresse.');
    const res = await provider.send({
      from: senderAddress(settings.email_from_name),
      to: email,
      replyTo: settings.email_reply_to,
      subject: `${settings.email_subject_prefix ? settings.email_subject_prefix + ' ' : ''}Testnachricht – ${settings.apartment_name}`,
      html: `<p style="font-family:Arial,sans-serif;font-size:15px;color:#0f2742">Der E-Mail-Versand des Davos-Kalenders funktioniert. ✅</p>`,
      text: 'Der E-Mail-Versand des Davos-Kalenders funktioniert.',
    });
    if (!res.ok) throw new HttpError(502, res.error ?? 'Versand fehlgeschlagen.');
    return json(req, { ok: true });
  }

  if (action === 'retry') {
    requireAdmin(caller);
    const deliveryId = str(body, 'delivery_id');
    const { data: d, error } = await db.from('booking_email_recipients').select('*').eq('id', deliveryId).maybeSingle();
    if (error || !d) throw new HttpError(404, 'Zustellung nicht gefunden.');
    if (d.status === 'gesendet') throw new HttpError(409, 'Diese E-Mail wurde bereits erfolgreich versendet.');
    let email = d.email as string;
    if (d.recipient_id) {
      const { data: r } = await db.from('email_recipients').select('email, active').eq('id', d.recipient_id).maybeSingle();
      if (r?.email) email = r.email; // ggf. korrigierte Adresse verwenden
      if (email !== d.email) await db.from('booking_email_recipients').update({ email }).eq('id', d.id);
    }
    const history = await loadHistory(d.history_id);
    const results = await deliver(provider, settings, history, [{ id: d.id, email, label: email }], d.attach_ics, caller);
    return json(req, { results });
  }

  if (action !== 'send') throw new HttpError(400, 'Unbekannte Aktion.');

  // ---------- send ----------
  const isAdmin = caller.role === 'admin';
  if (!isAdmin && !settings.users_can_notify) {
    throw new HttpError(403, 'E-Mail-Benachrichtigungen sind für normale Benutzer nicht freigegeben. Der Aufenthalt wurde gespeichert.');
  }
  const history = await loadHistory(str(body, 'history_id'));
  if (!isAdmin) {
    if (history.actor_id !== caller.id) throw new HttpError(403, 'Du kannst nur zu deinen eigenen Änderungen Benachrichtigungen senden.');
    const ageMin = (Date.now() - new Date(history.created_at).getTime()) / 60000;
    if (ageMin > FRESH_MINUTES) throw new HttpError(403, 'Die Änderung ist zu alt, um noch eine Benachrichtigung zu senden.');
    const { count } = await db.from('booking_email_recipients').select('id', { count: 'exact', head: true }).eq('history_id', history.id);
    if ((count ?? 0) > 0) throw new HttpError(409, 'Zu dieser Änderung wurde bereits eine Benachrichtigung versendet.');
  }

  const recipientIds = Array.isArray(body.recipient_ids) ? (body.recipient_ids as unknown[]).filter((x): x is string => typeof x === 'string').slice(0, 50) : [];
  const manualRaw = Array.isArray(body.manual_emails) ? (body.manual_emails as unknown[]).filter((x): x is string => typeof x === 'string') : [];
  const attachIcs = body.attach_ics === true;

  const manual = [...new Set(manualRaw.map((e) => e.trim().toLowerCase()).filter(Boolean))];
  if (manual.length > 0 && !isAdmin && !settings.users_can_add_manual_emails) {
    throw new HttpError(403, 'Manuelle E-Mail-Adressen sind nicht freigegeben.');
  }
  if (manual.length > (isAdmin ? 20 : settings.max_manual_emails)) {
    throw new HttpError(400, `Es sind höchstens ${isAdmin ? 20 : settings.max_manual_emails} zusätzliche Adressen erlaubt.`);
  }
  const invalid = manual.filter((e) => !isValidEmail(e));
  if (invalid.length) throw new HttpError(400, `Ungültige E-Mail-Adresse: ${invalid.join(', ')}`);

  let saved: { id: string; email: string; label: string }[] = [];
  if (recipientIds.length) {
    const { data, error } = await db.from('email_recipients').select('id, email, label').in('id', recipientIds).eq('active', true);
    if (error) throw new HttpError(500, 'Empfänger konnten nicht geladen werden.');
    saved = data ?? [];
  }

  // Duplikate entfernen (gleiche Adresse als gespeicherter und manueller Empfänger)
  const seen = new Set<string>();
  const targets: { recipient_id: string | null; manual_email: string | null; email: string; label: string }[] = [];
  for (const r of saved) {
    const e = r.email.toLowerCase();
    if (seen.has(e)) continue;
    seen.add(e);
    targets.push({ recipient_id: r.id, manual_email: null, email: e, label: r.label });
  }
  for (const e of manual) {
    if (seen.has(e)) continue;
    seen.add(e);
    targets.push({ recipient_id: null, manual_email: e, email: e, label: e });
  }
  if (targets.length === 0) throw new HttpError(400, 'Bitte mindestens einen Empfänger auswählen.');
  if (targets.length > MAX_RECIPIENTS) throw new HttpError(400, `Höchstens ${MAX_RECIPIENTS} Empfänger pro Nachricht.`);

  if (!isAdmin) {
    const since = new Date(Date.now() - 86_400_000).toISOString();
    const { count } = await db
      .from('booking_email_recipients')
      .select('id', { count: 'exact', head: true })
      .eq('requested_by', caller.id)
      .gte('created_at', since);
    if ((count ?? 0) + targets.length > settings.daily_email_limit_per_user) {
      throw new HttpError(429, 'Tageslimit für E-Mails erreicht. Bitte später erneut versuchen oder den Administrator kontaktieren.');
    }
  }

  const { data: inserted, error: insErr } = await db
    .from('booking_email_recipients')
    .insert(
      targets.map((t) => ({
        booking_id: history.action === 'geloescht' ? null : history.booking_id,
        history_id: history.id,
        recipient_id: t.recipient_id,
        manual_email: t.manual_email,
        email: t.email,
        event: history.action,
        attach_ics: attachIcs,
        status: 'ausstehend',
        requested_by: caller.id,
      })),
    )
    .select('id, email');
  if (insErr || !inserted) throw new HttpError(500, 'Versand konnte nicht vorbereitet werden.');

  const labelByEmail = new Map(targets.map((t) => [t.email, t.label]));
  const deliveries: Delivery[] = inserted.map((d) => ({ id: d.id, email: d.email, label: labelByEmail.get(d.email) ?? d.email }));
  const results = await deliver(provider, settings, history, deliveries, attachIcs, caller);

  // Normale Benutzer erhalten nur Bezeichnungen, nie gespeicherte Adressen.
  return json(req, {
    sent: results.filter((r) => r.status === 'gesendet').length,
    failed: results.filter((r) => r.status === 'fehlgeschlagen').length,
    results: results.map((r) => ({ label: r.label, status: r.status, error: isAdmin ? r.error : r.error ? 'Versand fehlgeschlagen' : undefined })),
  });
});
