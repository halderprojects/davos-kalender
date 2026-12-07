import { formatDateCH, formatDateShort, statusLabel } from './shared';
import type { HistoryEntry } from './types';

const FIELD_PHRASES: Record<string, string> = {
  title: 'den Titel',
  arrival: 'das Anreisedatum',
  departure: 'das Abreisedatum',
  guest_first_name: 'den Vornamen der Hauptperson',
  guest_last_name: 'den Nachnamen der Hauptperson',
  notes: 'die Notizen',
  status: 'den Status',
  color: 'die Farbe',
};

function fmt(field: string, v: unknown): string {
  if (v === null || v === undefined || v === '') return '–';
  if (field === 'arrival' || field === 'departure') return formatDateShort(String(v));
  if (field === 'status') return statusLabel(String(v));
  return String(v);
}

function joinGerman(parts: string[]): string {
  if (parts.length <= 1) return parts.join('');
  return `${parts.slice(0, -1).join(', ')} und ${parts[parts.length - 1]}`;
}

function guestOf(h: HistoryEntry): string {
  const d = h.new_data ?? h.old_data;
  return d ? `${d.guest_first_name ?? ''} ${d.guest_last_name ?? ''}`.trim() : 'Unbekannt';
}

function rangeOf(h: HistoryEntry): string {
  const d = h.new_data ?? h.old_data;
  return d?.arrival && d?.departure ? `${formatDateCH(d.arrival)} – ${formatDateCH(d.departure)}` : '';
}

/** Menschlich lesbarer Satz, z. B. „Sven Müller hat das Abreisedatum von 15.01. auf 16.01. geändert.“ */
export function describeHistory(h: HistoryEntry): string {
  const who = h.actor_name;
  switch (h.action) {
    case 'erstellt':
      return `${who} hat einen Aufenthalt erstellt (${guestOf(h)}, ${rangeOf(h)}).`;
    case 'geloescht':
      return `${who} hat den Aufenthalt von ${guestOf(h)} (${rangeOf(h)}) gelöscht.`;
    case 'storniert':
      return `${who} hat den Aufenthalt von ${guestOf(h)} (${rangeOf(h)}) storniert.`;
    case 'geaendert': {
      const parts = (h.changes ?? []).map((c) => {
        const phrase = FIELD_PHRASES[c.field] ?? c.label;
        if (c.field === 'notes' || c.field === 'color') return phrase;
        return `${phrase} von ${fmt(c.field, c.old)} auf ${fmt(c.field, c.new)}`;
      });
      return `${who} hat beim Aufenthalt von ${guestOf(h)} ${joinGerman(parts)} geändert.`;
    }
    default:
      return `${who}: ${h.action}`;
  }
}

export const ACTION_LABELS: Record<string, string> = {
  erstellt: 'Erstellt',
  geaendert: 'Geändert',
  storniert: 'Storniert',
  geloescht: 'Gelöscht',
};
