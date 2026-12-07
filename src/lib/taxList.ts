/**
 * Liste für die Zweitwohnungssteuer (nur für Administratoren).
 * Reine Logik ohne Oberfläche, damit sie getestet werden kann.
 */
import { addDays, formatDateCH, nightsBetween } from './shared';
import type { Booking } from './types';

export const DEFAULT_TAX_ADDRESS = 'Mittelstrasse 4, 7270 Davos Platz';

export interface TaxListOptions {
  from: string; // YYYY-MM-DD, erster Tag des Zeitraums
  to: string; // YYYY-MM-DD, letzter Tag des Zeitraums (inklusive)
  onlyConfirmed: boolean;
}

export interface TaxListRow {
  id: string;
  person: string;
  arrival: string;
  departure: string;
  nightsTotal: number;
  nightsInPeriod: number;
  partly: boolean; // Aufenthalt reicht über den gewählten Zeitraum hinaus
}

/** Nächte (Datum der Übernachtung) innerhalb von [from, to]. */
export function nightsInPeriod(arrival: string, departure: string, from: string, to: string): number {
  const start = arrival > from ? arrival : from;
  const endExclusive = addDays(to, 1);
  const end = departure < endExclusive ? departure : endExclusive;
  return end > start ? nightsBetween(start, end) : 0;
}

/** Stornierte Aufenthalte werden nie aufgeführt; berücksichtigt werden Aufenthalte mit mind. einer Nacht im Zeitraum. */
export function buildTaxList(bookings: Booking[], o: TaxListOptions): TaxListRow[] {
  if (!o.from || !o.to || o.from > o.to) return [];
  return bookings
    .filter((b) => b.status !== 'storniert' && (!o.onlyConfirmed || b.status === 'bestaetigt'))
    .map((b) => {
      const inPeriod = nightsInPeriod(b.arrival, b.departure, o.from, o.to);
      return {
        id: b.id,
        person: b.guest_full_name || `${b.guest_first_name} ${b.guest_last_name}`.trim(),
        arrival: b.arrival,
        departure: b.departure,
        nightsTotal: nightsBetween(b.arrival, b.departure),
        nightsInPeriod: inPeriod,
        partly: b.arrival < o.from || b.departure > addDays(o.to, 1),
      };
    })
    .filter((r) => r.nightsInPeriod > 0)
    .sort((a, b) => a.arrival.localeCompare(b.arrival) || a.person.localeCompare(b.person, 'de'));
}

function csvCell(v: string | number): string {
  const s = String(v);
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** CSV mit Semikolon und BOM, damit Excel (Schweiz) Umlaute und Spalten korrekt öffnet. */
export function taxListCsv(rows: TaxListRow[], address: string): string {
  const header = ['Nr.', 'Hauptperson', 'Von (Anreise)', 'Bis (Abreise)', 'Nächte im Zeitraum', 'Nächte gesamt', 'Ort'];
  const lines = rows.map((r, i) =>
    [i + 1, r.person, formatDateCH(r.arrival), formatDateCH(r.departure), r.nightsInPeriod, r.nightsTotal, address].map(csvCell).join(';'),
  );
  return '﻿' + [header.map(csvCell).join(';'), ...lines].join('\r\n') + '\r\n';
}

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Eigenständige, druckfertige HTML-Seite (Drucken oder „Als PDF sichern“). */
export function taxListHtml(rows: TaxListRow[], o: { address: string; from: string; to: string; apartmentName?: string; onlyConfirmed: boolean }): string {
  const total = rows.reduce((s, r) => s + r.nightsInPeriod, 0);
  const created = new Date().toLocaleDateString('de-CH', { timeZone: 'Europe/Zurich', day: '2-digit', month: '2-digit', year: 'numeric' });
  const body = rows
    .map(
      (r, i) => `<tr><td>${i + 1}</td><td>${esc(r.person)}</td><td>${formatDateCH(r.arrival)}</td><td>${formatDateCH(r.departure)}</td><td class="n">${r.nightsInPeriod}${r.partly ? '*' : ''}</td><td>${esc(o.address)}</td></tr>`,
    )
    .join('');
  return `<!DOCTYPE html><html lang="de-CH"><head><meta charset="utf-8"><title>Zweitwohnungssteuer ${formatDateCH(o.from)}–${formatDateCH(o.to)}</title>
<style>
body{font-family:Arial,Helvetica,sans-serif;color:#111;margin:24px;font-size:12px}
h1{font-size:18px;margin:0 0 4px}p{margin:2px 0}
table{border-collapse:collapse;width:100%;margin-top:14px}
th,td{border:1px solid #999;padding:5px 7px;text-align:left;vertical-align:top}
th{background:#eee}td.n{text-align:right}tfoot td{font-weight:bold}
.meta{color:#444}.note{margin-top:10px;color:#444;font-size:11px}
@page{size:A4;margin:15mm}@media print{body{margin:0}button{display:none}}
</style></head><body>
<button onclick="window.print()" style="float:right;padding:6px 12px">Drucken / Als PDF sichern</button>
<h1>Liste für die Zweitwohnungssteuer</h1>
<p class="meta"><strong>Objekt:</strong> ${esc(o.address)}${o.apartmentName ? ` (${esc(o.apartmentName)})` : ''}</p>
<p class="meta"><strong>Zeitraum:</strong> ${formatDateCH(o.from)} – ${formatDateCH(o.to)}${o.onlyConfirmed ? ' · nur bestätigte Aufenthalte' : ''}</p>
<p class="meta"><strong>Erstellt am:</strong> ${created}</p>
<table><thead><tr><th>Nr.</th><th>Hauptperson</th><th>Von (Anreise)</th><th>Bis (Abreise)</th><th>Nächte</th><th>Ort</th></tr></thead>
<tbody>${body || '<tr><td colspan="6">Keine Aufenthalte im gewählten Zeitraum.</td></tr>'}</tbody>
<tfoot><tr><td colspan="4">Total: ${rows.length} Aufenthalt${rows.length === 1 ? '' : 'e'}</td><td class="n">${total}</td><td></td></tr></tfoot></table>
${rows.some((r) => r.partly) ? '<p class="note">* Aufenthalt reicht über den Zeitraum hinaus; gezählt sind nur die Nächte innerhalb des Zeitraums.</p>' : ''}
<p class="note">Stornierte Aufenthalte sind nicht enthalten.</p>
</body></html>`;
}
