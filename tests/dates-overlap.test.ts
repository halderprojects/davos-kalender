import { describe, expect, it } from 'vitest';
import { addDays, formatDateCH, nightsBetween, nightsLabel, todayInZurich, validateDateRange } from '../supabase/functions/_shared/shared/dates.ts';
import { findFreeGaps, findOverlaps, rangesOverlap, sharedNights, stayOnDay } from '../supabase/functions/_shared/shared/overlap.ts';

describe('Datumslogik', () => {
  it('berechnet Übernachtungen', () => {
    expect(nightsBetween('2027-01-10', '2027-01-15')).toBe(5);
    expect(nightsLabel(1)).toBe('1 Nacht');
    expect(nightsLabel(5)).toBe('5 Nächte');
  });
  it('rechnet über Sommerzeit-Umstellung und Schaltjahr korrekt', () => {
    expect(nightsBetween('2027-03-27', '2027-03-29')).toBe(2);
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });
  it('formatiert Schweizer Datum', () => {
    expect(formatDateCH('2027-01-10')).toBe('10.01.2027');
  });
  it('bestimmt "heute" in Europe/Zurich', () => {
    // 31.12.2026 23:30 UTC = 01.01.2027 00:30 in Zürich
    expect(todayInZurich(new Date('2026-12-31T23:30:00Z'))).toBe('2027-01-01');
    // Sommerzeit: 30.06.2027 22:30 UTC = 01.07.2027 00:30
    expect(todayInZurich(new Date('2027-06-30T22:30:00Z'))).toBe('2027-07-01');
  });
  it('validiert Zeiträume', () => {
    expect(validateDateRange('2027-01-10', '2027-01-15')).toBeNull();
    expect(validateDateRange('2027-01-10', '2027-01-10')).toContain('nach dem Anreisedatum');
    expect(validateDateRange('2027-01-10', '2027-01-09')).not.toBeNull();
    expect(validateDateRange('2027-02-30', '2027-03-02')).not.toBeNull();
    expect(validateDateRange('', '2027-03-02')).not.toBeNull();
  });
});

describe('Überschneidungsprüfung', () => {
  const a = { id: 'a', arrival: '2027-01-10', departure: '2027-01-15', status: 'bestaetigt' };
  it('Wechseltag ist keine Überschneidung', () => {
    expect(rangesOverlap(a, { arrival: '2027-01-15', departure: '2027-01-20' })).toBe(false);
    expect(rangesOverlap(a, { arrival: '2027-01-05', departure: '2027-01-10' })).toBe(false);
  });
  it('erkennt echte Überschneidungen', () => {
    expect(rangesOverlap(a, { arrival: '2027-01-14', departure: '2027-01-16' })).toBe(true);
    expect(rangesOverlap(a, { arrival: '2027-01-11', departure: '2027-01-12' })).toBe(true); // innerhalb
    expect(rangesOverlap(a, { arrival: '2027-01-01', departure: '2027-01-31' })).toBe(true); // umschließt
    expect(sharedNights(a, { arrival: '2027-01-13', departure: '2027-01-20' })).toBe(2);
  });
  it('ignoriert stornierte und den eigenen Eintrag', () => {
    const list = [a, { id: 'b', arrival: '2027-01-12', departure: '2027-01-14', status: 'storniert' }];
    expect(findOverlaps({ id: 'a', arrival: '2027-01-10', departure: '2027-01-15' }, list)).toHaveLength(0);
    expect(findOverlaps({ arrival: '2027-01-12', departure: '2027-01-13' }, list).map((x) => x.id)).toEqual(['a']);
    expect(findOverlaps({ arrival: '2027-01-12', departure: '2027-01-13', status: 'storniert' }, list)).toHaveLength(0);
  });
  it('findet freie Zeiträume', () => {
    const gaps = findFreeGaps([a, { arrival: '2027-01-20', departure: '2027-01-25' }], '2027-01-01', '2027-02-01');
    expect(gaps).toEqual([
      { from: '2027-01-01', to: '2027-01-10', nights: 9 },
      { from: '2027-01-15', to: '2027-01-20', nights: 5 },
      { from: '2027-01-25', to: '2027-02-01', nights: 7 },
    ]);
  });
  it('zeigt, wer aktuell in der Wohnung ist', () => {
    expect(stayOnDay([a], '2027-01-12').current).toHaveLength(1);
    expect(stayOnDay([a], '2027-01-15').current).toHaveLength(0);
    expect(stayOnDay([a], '2027-01-15').departingToday).toHaveLength(1);
    expect(stayOnDay([a], '2027-01-10').arrivingToday).toHaveLength(1);
  });
});
