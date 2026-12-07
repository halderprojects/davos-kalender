/**
 * Datumslogik für ganztägige Aufenthalte.
 * Alle Aufenthaltsdaten sind reine Kalenderdaten (YYYY-MM-DD) ohne Uhrzeit –
 * damit gibt es keine Zeitzonen-Verschiebungen. "Heute" wird in Europe/Zurich bestimmt.
 */

export const TIME_ZONE = 'Europe/Zurich';

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isIsoDate(value: string): boolean {
  const m = ISO_DATE.exec(value);
  if (!m) return false;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
}

function toUtc(value: string): number {
  const m = ISO_DATE.exec(value);
  if (!m) throw new Error(`Ungültiges Datum: ${value}`);
  return Date.UTC(+m[1], +m[2] - 1, +m[3]);
}

function fromUtc(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/** Anzahl Übernachtungen = Abreisedatum − Anreisedatum. */
export function nightsBetween(arrival: string, departure: string): number {
  return Math.round((toUtc(departure) - toUtc(arrival)) / 86_400_000);
}

export function addDays(date: string, days: number): string {
  return fromUtc(toUtc(date) + days * 86_400_000);
}

/** Heutiges Datum in der Zeitzone Europe/Zurich als YYYY-MM-DD. */
export function todayInZurich(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

/** 2027-01-10 -> 10.01.2027 */
export function formatDateCH(date: string): string {
  const m = ISO_DATE.exec(date);
  return m ? `${m[3]}.${m[2]}.${m[1]}` : date;
}

/** 2027-01-10 -> 10.01. */
export function formatDateShort(date: string): string {
  const m = ISO_DATE.exec(date);
  return m ? `${m[3]}.${m[2]}.` : date;
}

const WEEKDAYS = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
const WEEKDAYS_LONG = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];

export function weekdayShort(date: string): string {
  return WEEKDAYS[new Date(toUtc(date)).getUTCDay()];
}

export function weekdayLong(date: string): string {
  return WEEKDAYS_LONG[new Date(toUtc(date)).getUTCDay()];
}

export function nightsLabel(n: number): string {
  return n === 1 ? '1 Nacht' : `${n} Nächte`;
}

/** Zeitraum-Validierung: Abreise muss nach Anreise liegen, max. 365 Nächte. */
export function validateDateRange(arrival: string, departure: string): string | null {
  if (!arrival || !isIsoDate(arrival)) return 'Bitte ein gültiges Anreisedatum wählen.';
  if (!departure || !isIsoDate(departure)) return 'Bitte ein gültiges Abreisedatum wählen.';
  const n = nightsBetween(arrival, departure);
  if (n < 1) return 'Das Abreisedatum muss nach dem Anreisedatum liegen.';
  if (n > 365) return 'Ein Aufenthalt darf höchstens 365 Nächte dauern.';
  return null;
}
