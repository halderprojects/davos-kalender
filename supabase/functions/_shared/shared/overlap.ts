import { addDays, nightsBetween } from './dates.ts';

export interface StayRange {
  id?: string;
  arrival: string; // YYYY-MM-DD
  departure: string; // YYYY-MM-DD (Abreisetag, Nacht davor ist die letzte Übernachtung)
  status?: string | null;
}

/**
 * Zwei Aufenthalte überschneiden sich, wenn sie mindestens eine gemeinsame Nacht haben.
 * Wechseltag (Abreise A = Anreise B) ist KEINE Überschneidung.
 * Halb-offene Intervalle [arrival, departure).
 */
export function rangesOverlap(a: StayRange, b: StayRange): boolean {
  return a.arrival < b.departure && b.arrival < a.departure;
}

/** Stornierte Aufenthalte blockieren keine Zeiträume. */
export function isBlocking(stay: StayRange): boolean {
  return stay.status !== 'storniert';
}

export function findOverlaps<T extends StayRange>(candidate: StayRange, existing: T[]): T[] {
  if (!isBlocking(candidate)) return [];
  return existing.filter((s) => s.id !== candidate.id && isBlocking(s) && rangesOverlap(candidate, s));
}

/** Anzahl gemeinsamer Nächte zweier Aufenthalte. */
export function sharedNights(a: StayRange, b: StayRange): number {
  const start = a.arrival > b.arrival ? a.arrival : b.arrival;
  const end = a.departure < b.departure ? a.departure : b.departure;
  return Math.max(0, nightsBetween(start, end));
}

export interface FreeGap {
  from: string; // erste freie Nacht
  to: string; // Tag, an dem die freie Phase endet (nächste Anreise bzw. Ende Zeitraum)
  nights: number;
}

/** Freie Zeiträume (Nächte) zwischen from und to (exklusiv). */
export function findFreeGaps(stays: StayRange[], from: string, to: string): FreeGap[] {
  const blocking = stays
    .filter(isBlocking)
    .filter((s) => s.departure > from && s.arrival < to)
    .sort((a, b) => (a.arrival < b.arrival ? -1 : a.arrival > b.arrival ? 1 : 0));
  const gaps: FreeGap[] = [];
  let cursor = from;
  for (const s of blocking) {
    if (s.arrival > cursor) gaps.push({ from: cursor, to: s.arrival, nights: nightsBetween(cursor, s.arrival) });
    if (s.departure > cursor) cursor = s.departure;
  }
  if (cursor < to) gaps.push({ from: cursor, to, nights: nightsBetween(cursor, to) });
  return gaps.filter((g) => g.nights > 0);
}

/** Ist am Datum `day` jemand in der Wohnung (Übernachtung von day auf day+1 oder Abreise an day)? */
export function stayOnDay<T extends StayRange>(stays: T[], day: string): { current: T[]; departingToday: T[]; arrivingToday: T[] } {
  const current = stays.filter((s) => isBlocking(s) && s.arrival <= day && day < s.departure);
  const departingToday = stays.filter((s) => isBlocking(s) && s.departure === day);
  const arrivingToday = current.filter((s) => s.arrival === day);
  return { current, departingToday, arrivingToday };
}

export { addDays };
