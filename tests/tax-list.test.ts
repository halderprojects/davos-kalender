import { describe, expect, it } from 'vitest';
import { buildTaxList, nightsInPeriod, taxListCsv } from '../src/lib/taxList';
import type { Booking } from '../src/lib/types';

function b(id: string, arrival: string, departure: string, status: Booking['status'] = 'bestaetigt', name = 'Anna Muster'): Booking {
  const [f, l] = name.split(' ');
  return { id, title: '', arrival, departure, guest_first_name: f, guest_last_name: l, guest_full_name: name, notes: null, status, color: '', sequence: 0, created_by: null, updated_by: null, created_at: '', updated_at: '' };
}

describe('Zweitwohnungssteuer-Liste', () => {
  it('zählt nur Nächte im Zeitraum', () => {
    expect(nightsInPeriod('2026-12-28', '2027-01-03', '2027-01-01', '2027-12-31')).toBe(2);
    expect(nightsInPeriod('2027-12-30', '2028-01-02', '2027-01-01', '2027-12-31')).toBe(2);
    expect(nightsInPeriod('2027-03-01', '2027-03-05', '2027-01-01', '2027-12-31')).toBe(4);
    expect(nightsInPeriod('2026-12-30', '2027-01-01', '2027-01-01', '2027-12-31')).toBe(0);
  });

  it('lässt Stornierte weg und sortiert nach Anreise', () => {
    const list = [
      b('1', '2027-05-01', '2027-05-03', 'bestaetigt', 'Zora Beispiel'),
      b('2', '2027-02-01', '2027-02-08', 'storniert'),
      b('3', '2027-01-10', '2027-01-12', 'angefragt', 'Max Meier'),
      b('4', '2026-12-30', '2027-01-01'),
    ];
    const all = buildTaxList(list, { from: '2027-01-01', to: '2027-12-31', onlyConfirmed: false });
    expect(all.map((r) => r.id)).toEqual(['3', '1']);
    const confirmed = buildTaxList(list, { from: '2027-01-01', to: '2027-12-31', onlyConfirmed: true });
    expect(confirmed.map((r) => r.id)).toEqual(['1']);
  });

  it('erzeugt CSV mit Semikolon und Adresse', () => {
    const rows = buildTaxList([b('1', '2027-01-10', '2027-01-12')], { from: '2027-01-01', to: '2027-12-31', onlyConfirmed: false });
    const csv = taxListCsv(rows, 'Mittelstrasse 4, 7270 Davos Platz');
    expect(csv).toContain('1;Anna Muster;10.01.2027;12.01.2027;2;2;Mittelstrasse 4, 7270 Davos Platz');
  });
});
