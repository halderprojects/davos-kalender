/**
 * E-Mail-Vorlagen im alpinen Design (mobiloptimiert, Tabellen-Layout für Outlook & Gmail).
 * Reine Funktionen ohne Abhängigkeiten – werden in der Edge Function verwendet und
 * mit Vitest getestet.
 */
import { formatDateCH, nightsBetween, nightsLabel, weekdayShort } from './dates.ts';
import { statusLabel } from './ics.ts';

export type NotificationEvent = 'erstellt' | 'geaendert' | 'geloescht' | 'storniert';

export interface MailBooking {
  title: string;
  arrival: string;
  departure: string;
  guest_first_name: string;
  guest_last_name: string;
  notes?: string | null;
  status?: string | null;
}

export interface MailInput {
  event: NotificationEvent;
  booking: MailBooking; // Neuer Stand (bei Löschung: letzter Stand)
  previous?: MailBooking | null; // Alter Stand bei Änderungen
  actorName: string;
  apartmentName: string;
  appUrl?: string | null;
  subjectPrefix?: string | null;
  icsAttached?: boolean;
}

export interface RenderedMail {
  subject: string;
  html: string;
  text: string;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Entfernt Zeilenumbrüche aus Betreffzeilen (Header-Injection-Schutz). */
function cleanHeader(value: string): string {
  return value.replace(/[\r\n]+/g, ' ').trim().slice(0, 200);
}

function guestName(b: MailBooking): string {
  return `${b.guest_first_name} ${b.guest_last_name}`;
}

function dateWithDay(d: string): string {
  return `${weekdayShort(d)}, ${formatDateCH(d)}`;
}

export interface ChangeLine {
  label: string;
  before: string;
  after: string;
}

/** Ermittelt die für Menschen relevanten Änderungen zwischen zwei Ständen. */
export function describeChanges(prev: MailBooking, next: MailBooking): ChangeLine[] {
  const changes: ChangeLine[] = [];
  if (prev.arrival !== next.arrival || prev.departure !== next.departure) {
    changes.push({
      label: 'Zeitraum',
      before: `${formatDateCH(prev.arrival)} – ${formatDateCH(prev.departure)} (${nightsLabel(nightsBetween(prev.arrival, prev.departure))})`,
      after: `${formatDateCH(next.arrival)} – ${formatDateCH(next.departure)} (${nightsLabel(nightsBetween(next.arrival, next.departure))})`,
    });
  }
  if (guestName(prev) !== guestName(next)) changes.push({ label: 'Hauptperson', before: guestName(prev), after: guestName(next) });
  if (prev.title !== next.title) changes.push({ label: 'Titel', before: prev.title, after: next.title });
  if ((prev.status ?? '') !== (next.status ?? '')) changes.push({ label: 'Status', before: statusLabel(prev.status), after: statusLabel(next.status) });
  if ((prev.notes ?? '').trim() !== (next.notes ?? '').trim())
    changes.push({ label: 'Notizen', before: (prev.notes ?? '').trim() || '—', after: (next.notes ?? '').trim() || '—' });
  return changes;
}

const EVENT_TEXT: Record<NotificationEvent, { subject: string; heading: string; intro: string; accent: string }> = {
  erstellt: {
    subject: 'Neuer Aufenthalt in Davos',
    heading: 'Neuer Aufenthalt',
    intro: 'Ein neuer Aufenthalt in der {apt} wurde eingetragen.',
    accent: '#1e4e8c',
  },
  geaendert: {
    subject: 'Aufenthalt in Davos geändert',
    heading: 'Aufenthalt geändert',
    intro: 'Ein Aufenthalt in der {apt} wurde geändert.',
    accent: '#2f7fb5',
  },
  storniert: {
    subject: 'Aufenthalt in Davos storniert',
    heading: 'Aufenthalt storniert',
    intro: 'Ein Aufenthalt in der {apt} wurde storniert.',
    accent: '#b4532a',
  },
  geloescht: {
    subject: 'Aufenthalt in Davos gelöscht',
    heading: 'Aufenthalt gelöscht',
    intro: 'Ein Aufenthalt in der {apt} wurde aus dem Kalender gelöscht.',
    accent: '#9b2c2c',
  },
};

function row(label: string, value: string): string {
  return `<tr><td style="padding:10px 0;border-bottom:1px solid #e6edf5;color:#5b6b7f;font-size:14px;width:42%;vertical-align:top;">${escapeHtml(label)}</td><td style="padding:10px 0;border-bottom:1px solid #e6edf5;color:#0f2742;font-size:15px;font-weight:600;vertical-align:top;">${escapeHtml(value)}</td></tr>`;
}

export function renderNotification(input: MailInput): RenderedMail {
  const t = EVENT_TEXT[input.event];
  const b = input.booking;
  const name = guestName(b);
  const nights = nightsBetween(b.arrival, b.departure);
  const prefix = input.subjectPrefix ? `${input.subjectPrefix.trim()} ` : '';
  const subject = cleanHeader(`${prefix}${t.subject} – ${name}`);
  const intro = t.intro.replace('{apt}', input.apartmentName);
  const changes = input.event === 'geaendert' && input.previous ? describeChanges(input.previous, b) : [];
  const actorLabel = input.event === 'erstellt' ? 'Erstellt von' : input.event === 'geloescht' ? 'Gelöscht von' : 'Geändert von';

  const details: [string, string][] = [
    ['Aufenthalt', b.title],
    ['Hauptperson', name],
    ['Anreise', dateWithDay(b.arrival)],
    ['Abreise', dateWithDay(b.departure)],
    ['Aufenthaltsdauer', nightsLabel(nights)],
  ];
  if (b.status) details.push(['Status', statusLabel(b.status)]);
  if (b.notes && b.notes.trim()) details.push(['Kommentar', b.notes.trim()]);
  details.push([actorLabel, input.actorName]);

  const changesHtml = changes.length
    ? `<tr><td style="padding:8px 28px 4px;"><div style="font-size:13px;letter-spacing:.08em;text-transform:uppercase;color:#5b6b7f;font-weight:700;margin:8px 0 8px;">Änderungen</div>${changes
        .map(
          (c) =>
            `<div style="background:#f3f7fb;border-radius:12px;padding:12px 14px;margin-bottom:8px;"><div style="font-size:13px;color:#5b6b7f;margin-bottom:4px;">${escapeHtml(c.label)}</div><div style="font-size:14px;color:#9b2c2c;text-decoration:line-through;">${escapeHtml(c.before)}</div><div style="font-size:15px;color:#0f2742;font-weight:700;">${escapeHtml(c.after)}</div></div>`,
        )
        .join('')}</td></tr>`
    : '';

  const button = input.appUrl
    ? `<tr><td align="center" style="padding:8px 28px 28px;"><a href="${escapeHtml(input.appUrl)}" style="display:inline-block;background:#0f2742;color:#ffffff;text-decoration:none;font-weight:600;font-size:15px;padding:13px 26px;border-radius:999px;">Kalender öffnen</a></td></tr>`
    : '';

  const icsHint = input.icsAttached && input.event !== 'geloescht'
    ? '<p style="margin:0 0 6px;font-size:13px;color:#5b6b7f;">📅 Im Anhang finden Sie eine Kalenderdatei (.ics), mit der Sie den Aufenthalt direkt in Outlook übernehmen können.</p>'
    : input.icsAttached
      ? '<p style="margin:0 0 6px;font-size:13px;color:#5b6b7f;">📅 Im Anhang finden Sie eine Kalenderdatei (.ics), mit der Sie den Eintrag in Outlook als abgesagt markieren können.</p>'
      : '';

  const html = `<!DOCTYPE html>
<html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;padding:0;background:#e9eff6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#e9eff6;padding:24px 12px;"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:20px;overflow:hidden;box-shadow:0 8px 30px rgba(15,39,66,.12);">
<tr><td style="background:#0f2742;background-image:linear-gradient(135deg,#0f2742 0%,#1e4e8c 60%,#9cc7e8 140%);padding:30px 28px 26px;">
<div style="font-size:12px;letter-spacing:.22em;text-transform:uppercase;color:#bcd8f0;font-weight:600;">${escapeHtml(input.apartmentName)} · Davos</div>
<div style="font-size:26px;line-height:1.25;color:#ffffff;font-weight:700;margin-top:8px;font-family:Georgia,'Times New Roman',serif;">${escapeHtml(t.heading)}</div>
<div style="height:3px;width:48px;background:${t.accent === '#1e4e8c' ? '#9cc7e8' : t.accent};border-radius:3px;margin-top:14px;"></div>
</td></tr>
<tr><td style="padding:24px 28px 4px;"><p style="margin:0;font-size:16px;line-height:1.5;color:#0f2742;">${escapeHtml(intro)}</p></td></tr>
<tr><td style="padding:12px 28px 8px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${details.map(([l, v]) => row(l, v)).join('')}</table></td></tr>
${changesHtml}
<tr><td style="padding:8px 28px 8px;">${icsHint}</td></tr>
${button}
<tr><td style="background:#f3f7fb;padding:16px 28px;font-size:12px;line-height:1.5;color:#7a8a9c;">Diese Nachricht wurde automatisch vom privaten Belegungskalender der ${escapeHtml(input.apartmentName)} versendet. Bitte nicht direkt antworten.</td></tr>
</table></td></tr></table></body></html>`;

  const textLines = [
    t.heading.toUpperCase(),
    '',
    intro,
    '',
    ...details.map(([l, v]) => `${l}: ${v}`),
  ];
  if (changes.length) {
    textLines.push('', 'Änderungen:');
    for (const c of changes) textLines.push(`- ${c.label}: ${c.before} → ${c.after}`);
  }
  if (input.appUrl) textLines.push('', `Kalender öffnen: ${input.appUrl}`);
  textLines.push('', `— ${input.apartmentName}, Davos`);

  return { subject, html, text: textLines.join('\n') };
}
