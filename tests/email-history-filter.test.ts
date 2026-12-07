import { describe, expect, it } from 'vitest';
import { describeChanges, renderNotification } from '../supabase/functions/_shared/shared/emailTemplates.ts';
import { describeHistory } from '../src/lib/history.ts';
import { filterBookings } from '../src/lib/filters.ts';
import type { Booking, HistoryEntry } from '../src/lib/types.ts';

const b = { title: 'Skiwoche', arrival: '2027-01-10', departure: '2027-01-15', guest_first_name: 'Sven', guest_last_name: 'Müller', notes: null, status: 'bestaetigt' };

describe('E-Mail-Vorlagen', () => {
  it('erzeugt Betreff und Inhalt für neue Aufenthalte', () => {
    const m = renderNotification({ event: 'erstellt', booking: b, actorName: 'Max Mustermann', apartmentName: 'Ferienwohnung Davos' });
    expect(m.subject).toBe('Neuer Aufenthalt in Davos – Sven Müller');
    expect(m.text).toContain('Hauptperson: Sven Müller');
    expect(m.text).toContain('Anreise: So, 10.01.2027');
    expect(m.text).toContain('Abreise: Fr, 15.01.2027');
    expect(m.text).toContain('Aufenthaltsdauer: 5 Nächte');
    expect(m.text).toContain('Erstellt von: Max Mustermann');
    expect(m.html).toContain('viewport');
  });
  it('zeigt alten und neuen Zeitraum bei Änderungen', () => {
    const m = renderNotification({ event: 'geaendert', booking: { ...b, departure: '2027-01-16' }, previous: b, actorName: 'Sven Müller', apartmentName: 'FeWo' });
    expect(m.text).toContain('Zeitraum: 10.01.2027 – 15.01.2027 (5 Nächte) → 10.01.2027 – 16.01.2027 (6 Nächte)');
    expect(describeChanges(b, { ...b, guest_last_name: 'Meier' })[0].label).toBe('Hauptperson');
  });
  it('schützt vor HTML- und Header-Injection', () => {
    const m = renderNotification({ event: 'erstellt', booking: { ...b, notes: '<img src=x onerror=alert(1)>' }, actorName: 'A\r\nBcc: x', apartmentName: 'FeWo', subjectPrefix: '[D]\r\nX' });
    expect(m.html).not.toContain('<img src=x');
    expect(m.html).toContain('&lt;img');
    expect(m.subject).not.toMatch(/[\r\n]/);
  });
  it('kennt Lösch- und Storno-Vorlagen', () => {
    expect(renderNotification({ event: 'geloescht', booking: b, actorName: 'X', apartmentName: 'F' }).subject).toContain('gelöscht');
    expect(renderNotification({ event: 'storniert', booking: b, actorName: 'X', apartmentName: 'F' }).subject).toContain('storniert');
  });
});

describe('Änderungsverlauf', () => {
  it('formuliert verständliche Sätze', () => {
    const h: HistoryEntry = {
      id: '1', booking_id: 'b', action: 'geaendert', actor_id: null, actor_name: 'Sven Müller', created_at: '2026-12-07T10:00:00Z',
      old_data: b as Partial<Booking>, new_data: { ...b, departure: '2027-01-16' } as Partial<Booking>,
      changes: [{ field: 'departure', label: 'Abreisedatum', old: '2027-01-15', new: '2027-01-16' }],
    };
    expect(describeHistory(h)).toBe('Sven Müller hat beim Aufenthalt von Sven Müller das Abreisedatum von 15.01. auf 16.01. geändert.');
    expect(describeHistory({ ...h, action: 'erstellt', actor_name: 'Max Mustermann', changes: [] })).toContain('Max Mustermann hat einen Aufenthalt erstellt');
  });
});

describe('Suche und Filter', () => {
  const mk = (id: string, name: string, arrival: string, departure: string, status: Booking['status'] = 'bestaetigt'): Booking => ({
    id, title: 'Aufenthalt', arrival, departure, guest_first_name: name.split(' ')[0], guest_last_name: name.split(' ')[1], guest_full_name: name,
    notes: null, status, color: '#1e4e8c', sequence: 0, created_by: null, updated_by: null, created_at: '', updated_at: '',
  });
  const list = [mk('1', 'Sven Müller', '2027-01-10', '2027-01-15'), mk('2', 'Anna Zürcher', '2027-02-01', '2027-02-05'), mk('3', 'Max Muster', '2027-01-30', '2027-02-02', 'storniert')];
  it('sucht akzentunabhängig', () => {
    expect(filterBookings(list, { query: 'muller' }).map((x) => x.id)).toEqual(['1']);
    expect(filterBookings(list, { query: 'zurcher' }).map((x) => x.id)).toEqual(['2']);
  });
  it('filtert nach Monat (überlappend) und blendet Stornierte aus', () => {
    expect(filterBookings(list, { month: '2027-02' }).map((x) => x.id)).toEqual(['2']);
    expect(filterBookings(list, { month: '2027-02', showCancelled: true }).map((x) => x.id)).toEqual(['2', '3']);
  });
  it('filtert nach Person und Zeitraum', () => {
    expect(filterBookings(list, { person: 'Sven Müller' })).toHaveLength(1);
    expect(filterBookings(list, { from: '2027-01-16', to: '2027-01-31' })).toHaveLength(0);
    expect(filterBookings(list, { from: '2027-01-15', to: '2027-01-31' })).toHaveLength(1); // Abreisetag zählt
  });
});
