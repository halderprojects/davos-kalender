import type { EventInput } from '@fullcalendar/core';
import { addDays, isBlocking, nightsBetween } from '../lib/shared';
import type { Booking } from '../lib/types';

/**
 * Halbe An- und Abreisetage im Raster (Monat, Woche, Tag):
 * Ein Balken belegt für FullCalendar nur die Nächte (Anreise bis Vortag der Abreise) und wird per CSS
 * um einen halben Tag nach rechts verschoben. So liegen Abreise und Anreise am selben Tag nebeneinander.
 * Beginnt mit dem Abreisetag eine neue Zeile (Montag bzw. Tagesansicht), zeichnet ihn ein eigenes Reststück.
 */
const isMonday = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay() === 1;

export function toEvents(b: Booking, view: string): EventInput[] {
  const cancelled = b.status === 'storniert';
  const color = cancelled ? '#cbd5e1' : b.color;
  const base: EventInput = {
    id: b.id,
    title: b.guest_full_name,
    start: b.arrival,
    end: b.departure,
    allDay: true,
    backgroundColor: color,
    borderColor: color,
    textColor: cancelled ? '#475569' : '#ffffff',
    classNames: cancelled ? ['opacity-70', 'line-through'] : [],
    extendedProps: { booking: b, rest: false, rank: 1 },
  };
  // Agenda: Enddatum ist exklusiv, +1 Tag, damit auch der Abreisetag aufgeführt wird.
  if (view.startsWith('list')) return [{ ...base, end: addDays(b.departure, 1) }];
  if (view !== 'dayGridDay' && !isMonday(b.departure)) return [base];
  return [
    base,
    {
      ...base,
      id: `${b.id}:abreise`,
      start: b.departure,
      end: addDays(b.departure, 1),
      classNames: [...(base.classNames as string[]), 'stay-rest'],
      extendedProps: { booking: b, rest: true, rank: 0 },
    },
  ];
}

/** Anzahl Tage, die ein Balkenstück ab `from` in seiner Zeile einnimmt (Zeilen enden am Sonntag). */
export function segmentDays(from: string, departure: string, view: string): number {
  if (view === 'dayGridDay') return 1;
  const weekday = (new Date(`${from}T00:00:00Z`).getUTCDay() + 6) % 7;
  return Math.max(1, Math.min(nightsBetween(from, departure), 7 - weekday));
}

export interface DayHalves {
  /** Vormittag: wer in der Nacht davor da war */
  morning?: Booking;
  /** Nachmittag: wer in der folgenden Nacht da ist */
  evening?: Booking;
}

/** Belegung je Tag, getrennt nach Tageshälften. Stornierte Aufenthalte zählen nicht. */
export function occupancyByDay(bookings: Booking[], from: string, to: string): Map<string, DayHalves> {
  const days = new Map<string, DayHalves>();
  const put = (day: string, half: keyof DayHalves, b: Booking) => {
    if (day < from || day > to) return;
    const entry = days.get(day) ?? {};
    entry[half] ??= b;
    days.set(day, entry);
  };
  for (const b of bookings) {
    if (!isBlocking(b) || b.departure < from || b.arrival > to) continue;
    for (let d = b.arrival; d < b.departure; d = addDays(d, 1)) {
      put(d, 'evening', b);
      put(addDays(d, 1), 'morning', b);
    }
  }
  return days;
}
