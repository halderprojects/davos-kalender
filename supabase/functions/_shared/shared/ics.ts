/**
 * Outlook-kompatible iCalendar-Erzeugung (RFC 5545).
 * Wird vom Frontend (Button „In Outlook übernehmen“) und von der Edge Function
 * (E-Mail-Anhang) gemeinsam verwendet.
 *
 * Wichtige Details:
 *  - Ganztägige Termine mit DTSTART;VALUE=DATE / DTEND;VALUE=DATE.
 *  - DTEND ist laut RFC 5545 EXKLUSIV. Damit der Abreisetag im Kalender noch
 *    sichtbar ist (die Person ist am Abreisetag noch in der Wohnung), wird
 *    DTEND = Abreisedatum + 1 Tag gesetzt. Beispiel: 10.01.–15.01. ⇒ DTEND 20270116.
 *  - Zeilenumbrüche CRLF, Zeilen werden nach 75 Bytes (UTF-8) gefaltet.
 *  - Text wird gemäß RFC escaped (\\ ; , Zeilenumbruch).
 *  - Eindeutige UID pro Aufenthalt + SEQUENCE, damit Outlook Aktualisierungen erkennt.
 *  - TRANSP:TRANSPARENT, damit der Termin den eigenen Kalender nicht als "beschäftigt" blockiert.
 */
import { addDays, formatDateCH, nightsBetween, nightsLabel, TIME_ZONE } from './dates.ts';

export interface IcsBooking {
  id: string;
  title: string;
  arrival: string;
  departure: string;
  guest_first_name: string;
  guest_last_name: string;
  notes?: string | null;
  status?: string | null;
  sequence?: number | null;
  updated_at?: string | null;
  created_at?: string | null;
}

export interface IcsOptions {
  apartmentName?: string;
  uidDomain?: string;
  cancelled?: boolean;
  now?: Date;
}

const STATUS_LABELS: Record<string, string> = {
  bestaetigt: 'Bestätigt',
  angefragt: 'Angefragt',
  vorlaeufig: 'Vorläufig',
  storniert: 'Storniert',
};

export function statusLabel(status: string | null | undefined): string {
  return status ? STATUS_LABELS[status] ?? status : 'Ohne Status';
}

export function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r\n|\r|\n/g, '\\n');
}

/** Faltet eine Zeile auf max. 75 Bytes (UTF-8), ohne Multibyte-Zeichen zu zerschneiden. */
export function foldLine(line: string): string {
  const encoder = new TextEncoder();
  const out: string[] = [];
  let current = '';
  let currentBytes = 0;
  for (const ch of line) {
    const len = encoder.encode(ch).length;
    const limit = out.length === 0 ? 75 : 74; // Folgezeilen beginnen mit einem Leerzeichen
    if (currentBytes + len > limit) {
      out.push(current);
      current = ch;
      currentBytes = len;
    } else {
      current += ch;
      currentBytes += len;
    }
  }
  out.push(current);
  return out.join('\r\n ');
}

function icsDate(date: string): string {
  return date.replace(/-/g, '');
}

function icsUtcStamp(d: Date): string {
  return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

const VTIMEZONE_ZURICH = [
  'BEGIN:VTIMEZONE',
  'TZID:Europe/Zurich',
  'BEGIN:DAYLIGHT',
  'TZOFFSETFROM:+0100',
  'TZOFFSETTO:+0200',
  'TZNAME:CEST',
  'DTSTART:19700329T020000',
  'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU',
  'END:DAYLIGHT',
  'BEGIN:STANDARD',
  'TZOFFSETFROM:+0200',
  'TZOFFSETTO:+0100',
  'TZNAME:CET',
  'DTSTART:19701025T030000',
  'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU',
  'END:STANDARD',
  'END:VTIMEZONE',
];

export function buildDescription(b: IcsBooking, apartmentName: string): string {
  const nights = nightsBetween(b.arrival, b.departure);
  const lines = [
    `Aufenthalt in der ${apartmentName}`,
    `Hauptperson: ${b.guest_first_name} ${b.guest_last_name}`,
    `Anreise: ${formatDateCH(b.arrival)}`,
    `Abreise: ${formatDateCH(b.departure)}`,
    `Dauer: ${nightsLabel(nights)}`,
    `Status: ${statusLabel(b.status)}`,
  ];
  if (b.notes && b.notes.trim()) lines.push('', `Notizen: ${b.notes.trim()}`);
  return lines.join('\n');
}

export function buildIcs(b: IcsBooking, opts: IcsOptions = {}): string {
  const apartment = opts.apartmentName ?? 'Ferienwohnung Davos';
  const uidDomain = opts.uidDomain ?? 'davos-kalender';
  const now = opts.now ?? new Date();
  const cancelled = opts.cancelled || b.status === 'storniert';
  const guest = `${b.guest_first_name} ${b.guest_last_name}`;
  const summary = `${cancelled ? 'ABGESAGT: ' : ''}${b.title} – ${guest}`;
  const lastModified = b.updated_at ? new Date(b.updated_at) : now;
  const created = b.created_at ? new Date(b.created_at) : now;
  const icsStatus = cancelled ? 'CANCELLED' : b.status === 'angefragt' || b.status === 'vorlaeufig' ? 'TENTATIVE' : 'CONFIRMED';

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Davos Kalender//Ferienwohnung//DE',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-TIMEZONE:${TIME_ZONE}`,
    ...VTIMEZONE_ZURICH,
    'BEGIN:VEVENT',
    `UID:${b.id}@${uidDomain}`,
    `DTSTAMP:${icsUtcStamp(now)}`,
    `CREATED:${icsUtcStamp(created)}`,
    `LAST-MODIFIED:${icsUtcStamp(lastModified)}`,
    `SEQUENCE:${Math.max(0, b.sequence ?? 0) + (opts.cancelled ? 1 : 0)}`,
    `DTSTART;VALUE=DATE:${icsDate(b.arrival)}`,
    `DTEND;VALUE=DATE:${icsDate(addDays(b.departure, 1))}`,
    `SUMMARY:${escapeIcsText(summary)}`,
    `DESCRIPTION:${escapeIcsText(buildDescription(b, apartment))}`,
    `LOCATION:${escapeIcsText(`${apartment}, Davos, Schweiz`)}`,
    `STATUS:${icsStatus}`,
    'TRANSP:TRANSPARENT',
    'CLASS:PRIVATE',
    'X-MICROSOFT-CDO-ALLDAYEVENT:TRUE',
    'X-MICROSOFT-CDO-BUSYSTATUS:FREE',
    'X-MICROSOFT-CDO-INTENDEDSTATUS:FREE',
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return lines.map(foldLine).join('\r\n') + '\r\n';
}

export function icsFileName(b: Pick<IcsBooking, 'arrival' | 'guest_last_name'>): string {
  const safe = b.guest_last_name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `Aufenthalt-Davos-${b.arrival}-${safe || 'Gast'}.ics`;
}
