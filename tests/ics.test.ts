import { describe, expect, it } from 'vitest';
import { buildIcs, escapeIcsText, foldLine, icsFileName } from '../supabase/functions/_shared/shared/ics.ts';

const booking = {
  id: '6f1c0e3a-1111-4c2b-9a6e-0123456789ab',
  title: 'Skiwoche; Familie, Davos',
  arrival: '2027-01-10',
  departure: '2027-01-15',
  guest_first_name: 'Sven',
  guest_last_name: 'Müller',
  notes: 'Ankunft spät\nSchlüssel beim Nachbarn',
  status: 'bestaetigt',
  sequence: 2,
  created_at: '2026-12-06T10:00:00Z',
  updated_at: '2026-12-06T11:00:00Z',
};
const now = new Date('2026-12-06T12:00:00Z');

function unfold(ics: string): string[] {
  return ics.replace(/\r\n /g, '').split('\r\n');
}

describe('ICS-Export (Outlook)', () => {
  const ics = buildIcs(booking, { now, apartmentName: 'Ferienwohnung Davos' });
  const lines = unfold(ics);

  it('verwendet CRLF und endet mit CRLF', () => {
    expect(ics.endsWith('\r\n')).toBe(true);
    expect(ics.replace(/\r\n/g, '')).not.toMatch(/\n/);
  });
  it('enthält Pflichtfelder', () => {
    expect(lines).toContain('BEGIN:VCALENDAR');
    expect(lines).toContain('VERSION:2.0');
    expect(lines.some((l) => l.startsWith('PRODID:'))).toBe(true);
    expect(lines).toContain('METHOD:PUBLISH');
    expect(lines).toContain(`UID:${booking.id}@davos-kalender`);
    expect(lines).toContain('DTSTAMP:20261206T120000Z');
    expect(lines).toContain('SEQUENCE:2');
    expect(lines).toContain('END:VCALENDAR');
  });
  it('behandelt ganztägige Daten korrekt (DTEND exklusiv = Abreise + 1 Tag)', () => {
    expect(lines).toContain('DTSTART;VALUE=DATE:20270110');
    expect(lines).toContain('DTEND;VALUE=DATE:20270116');
    expect(lines).toContain('X-MICROSOFT-CDO-ALLDAYEVENT:TRUE');
  });
  it('enthält Zeitzone Europe/Zurich', () => {
    expect(lines).toContain('BEGIN:VTIMEZONE');
    expect(lines).toContain('TZID:Europe/Zurich');
  });
  it('escaped Sonderzeichen und Zeilenumbrüche', () => {
    expect(lines).toContain('SUMMARY:Skiwoche\\; Familie\\, Davos – Sven Müller');
    const desc = lines.find((l) => l.startsWith('DESCRIPTION:'))!;
    expect(desc).toContain('Hauptperson: Sven Müller');
    expect(desc).toContain('Anreise: 10.01.2027\\nAbreise: 15.01.2027');
    expect(desc).toContain('Dauer: 5 Nächte');
    expect(desc).toContain('Ankunft spät\\nSchlüssel');
    expect(escapeIcsText('a\\b')).toBe('a\\\\b');
  });
  it('faltet lange Zeilen auf max. 75 Bytes', () => {
    for (const raw of ics.split('\r\n')) expect(new TextEncoder().encode(raw).length).toBeLessThanOrEqual(75);
    const long = 'DESCRIPTION:' + 'ä'.repeat(100);
    expect(foldLine(long).split('\r\n ').join('')).toBe(long);
  });
  it('markiert Absagen', () => {
    const c = unfold(buildIcs(booking, { now, cancelled: true }));
    expect(c).toContain('STATUS:CANCELLED');
    expect(c).toContain('SEQUENCE:3');
    expect(c.find((l) => l.startsWith('SUMMARY:'))).toContain('ABGESAGT');
  });
  it('erzeugt sichere Dateinamen', () => {
    expect(icsFileName(booking)).toBe('Aufenthalt-Davos-2027-01-10-Muller.ics');
  });
});
