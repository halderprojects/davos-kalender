import type { Booking, BookingStatus } from './types';

export interface BookingFilter {
  query?: string;
  person?: string; // vollständiger Name der Hauptperson
  status?: BookingStatus | 'ohne' | '';
  month?: string; // YYYY-MM
  from?: string; // YYYY-MM-DD
  to?: string; // YYYY-MM-DD
  showCancelled?: boolean;
}

function norm(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

function lastDayOfMonth(month: string): string {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(Date.UTC(y, m, 0));
  return d.toISOString().slice(0, 10);
}

/** Filtert Aufenthalte nach Suchbegriff, Person, Status, Monat und Zeitraum (Überlappungslogik). */
export function filterBookings(list: Booking[], f: BookingFilter): Booking[] {
  const q = f.query ? norm(f.query.trim()) : '';
  let from = f.from || '';
  let to = f.to || '';
  if (f.month) {
    from = `${f.month}-01`;
    to = lastDayOfMonth(f.month);
  }
  return list.filter((b) => {
    if (!f.showCancelled && b.status === 'storniert' && f.status !== 'storniert') return false;
    if (q && !norm(`${b.guest_full_name} ${b.title} ${b.notes ?? ''}`).includes(q)) return false;
    if (f.person && b.guest_full_name !== f.person) return false;
    if (f.status === 'ohne' && b.status) return false;
    if (f.status && f.status !== 'ohne' && b.status !== f.status) return false;
    // Aufenthalt berührt den Zeitraum [from, to] (inklusive Abreisetag)
    if (from && b.departure < from) return false;
    if (to && b.arrival > to) return false;
    return true;
  });
}

export function distinctPersons(list: Booking[]): string[] {
  return [...new Set(list.map((b) => b.guest_full_name))].sort((a, b) => a.localeCompare(b, 'de'));
}
