import { useMemo, useState } from 'react';
import { FileSpreadsheet, Landmark, Printer } from 'lucide-react';
import { useAuth } from '../../lib/auth';
import { useBookings } from '../../lib/bookings';
import { formatDateCH, todayInZurich } from '../../lib/shared';
import { buildTaxList, DEFAULT_TAX_ADDRESS, taxListCsv, taxListHtml } from '../../lib/taxList';
import { EmptyState, LoadingBlock, Toggle, useToast } from '../../components/ui';

const ADDRESS_KEY = 'davos-kalender:zws-adresse';

function loadAddress(): string {
  try {
    return localStorage.getItem(ADDRESS_KEY) || DEFAULT_TAX_ADDRESS;
  } catch {
    return DEFAULT_TAX_ADDRESS;
  }
}

export function TaxListPage() {
  const toast = useToast();
  const { settings } = useAuth();
  const { bookings, loading, error } = useBookings();
  const thisYear = Number(todayInZurich().slice(0, 4));
  const [mode, setMode] = useState<'jahr' | 'zeitraum'>('jahr');
  const [year, setYear] = useState(thisYear);
  const [from, setFrom] = useState(`${thisYear}-01-01`);
  const [to, setTo] = useState(`${thisYear}-12-31`);
  const [onlyConfirmed, setOnlyConfirmed] = useState(false);
  const [address, setAddress] = useState(loadAddress);

  const period = mode === 'jahr' ? { from: `${year}-01-01`, to: `${year}-12-31` } : { from, to };
  const periodInvalid = !period.from || !period.to || period.from > period.to;

  const years = useMemo(() => {
    const ys = new Set<number>([thisYear]);
    for (const b of bookings) {
      ys.add(Number(b.arrival.slice(0, 4)));
      ys.add(Number(b.departure.slice(0, 4)));
    }
    return [...ys].sort((a, b) => b - a);
  }, [bookings, thisYear]);

  const rows = useMemo(
    () => buildTaxList(bookings, { from: period.from, to: period.to, onlyConfirmed }),
    [bookings, period.from, period.to, onlyConfirmed],
  );
  const totalNights = rows.reduce((s, r) => s + r.nightsInPeriod, 0);
  const addr = address.trim() || DEFAULT_TAX_ADDRESS;

  function changeAddress(v: string) {
    setAddress(v);
    try {
      localStorage.setItem(ADDRESS_KEY, v);
    } catch {
      /* ignorieren */
    }
  }

  function fileBase() {
    return mode === 'jahr' ? `Zweitwohnungssteuer_${year}` : `Zweitwohnungssteuer_${period.from}_bis_${period.to}`;
  }

  function downloadCsv() {
    const blob = new Blob([taxListCsv(rows, addr)], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${fileBase()}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  function openPrint() {
    const w = window.open('', '_blank');
    if (!w) {
      toast.error('Fenster wurde blockiert', 'Bitte Pop-ups für diese Seite erlauben und erneut versuchen.');
      return;
    }
    w.document.open();
    w.document.write(taxListHtml(rows, { address: addr, from: period.from, to: period.to, apartmentName: settings?.apartment_name, onlyConfirmed }));
    w.document.close();
    w.focus();
    window.setTimeout(() => w.print(), 400);
  }

  return (
    <section className="panel-light overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
        <div>
          <h2 className="card-title">Zweitwohnungssteuer</h2>
          <p className="text-sm text-slate-500">Liste aller Aufenthalte mit Hauptperson, Zeitraum und Ort – zum Drucken, als PDF oder für Excel.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className="btn-outline" onClick={downloadCsv} disabled={periodInvalid || rows.length === 0}>
            <FileSpreadsheet className="h-4 w-4" /> Excel (CSV)
          </button>
          <button className="btn-primary" onClick={openPrint} disabled={periodInvalid}>
            <Printer className="h-4 w-4" /> Drucken / PDF
          </button>
        </div>
      </div>

      <div className="grid gap-4 border-b border-slate-100 px-5 py-4 md:grid-cols-2">
        <div>
          <label className="field-label">Zeitraum</label>
          <div className="flex flex-wrap gap-2">
            <select className="field-input w-40" value={mode} onChange={(e) => setMode(e.target.value as typeof mode)}>
              <option value="jahr">Kalenderjahr</option>
              <option value="zeitraum">Eigener Zeitraum</option>
            </select>
            {mode === 'jahr' ? (
              <select className="field-input w-32" value={year} onChange={(e) => setYear(Number(e.target.value))}>
                {years.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            ) : (
              <>
                <input type="date" className="field-input w-40" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="Von" />
                <input type="date" className="field-input w-40" value={to} onChange={(e) => setTo(e.target.value)} aria-label="Bis" />
              </>
            )}
          </div>
          {periodInvalid && <p className="field-error">Das Enddatum muss nach dem Startdatum liegen.</p>}
        </div>
        <div>
          <label className="field-label">Ort (Adresse der Wohnung)</label>
          <input className="field-input" value={address} onChange={(e) => changeAddress(e.target.value)} placeholder={DEFAULT_TAX_ADDRESS} />
          <p className="field-hint">Wird auf diesem Gerät gespeichert.</p>
        </div>
        <div className="md:col-span-2">
          <Toggle
            checked={onlyConfirmed}
            onChange={setOnlyConfirmed}
            label="Nur bestätigte Aufenthalte"
            description="Aus: Alle Aufenthalte ausser stornierten (auch angefragte und vorläufige). Stornierte erscheinen nie."
          />
        </div>
      </div>

      {error ? (
        <div className="p-5 text-sm text-red-600">{error}</div>
      ) : loading ? (
        <LoadingBlock />
      ) : rows.length === 0 ? (
        <EmptyState icon={<Landmark className="h-6 w-6" />} title="Keine Aufenthalte im gewählten Zeitraum" />
      ) : (
        <div className="overflow-x-auto">
          <table className="table-clean table-stack sm:min-w-[760px]">
            <thead>
              <tr>
                <th>Nr.</th>
                <th>Hauptperson</th>
                <th>Von (Anreise)</th>
                <th>Bis (Abreise)</th>
                <th className="text-right">Nächte</th>
                <th>Ort</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.id}>
                  <td data-label="Nr." className="text-slate-500">{i + 1}</td>
                  <td data-label="Hauptperson" className="font-medium text-night-900">{r.person}</td>
                  <td data-label="Von (Anreise)" className="whitespace-nowrap">{formatDateCH(r.arrival)}</td>
                  <td data-label="Bis (Abreise)" className="whitespace-nowrap">{formatDateCH(r.departure)}</td>
                  <td data-label="Nächte" className="text-right" title={r.partly ? `Gesamter Aufenthalt: ${r.nightsTotal} Nächte` : undefined}>
                    {r.nightsInPeriod}
                    {r.partly && '*'}
                  </td>
                  <td data-label="Ort" className="text-slate-600">{addr}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={4} className="font-semibold text-night-900">
                  Total: {rows.length} Aufenthalt{rows.length === 1 ? '' : 'e'}
                </td>
                <td data-label="Nächte" className="text-right font-semibold text-night-900">{totalNights}</td>
                <td />
              </tr>
            </tfoot>
          </table>
          {rows.some((r) => r.partly) && (
            <p className="px-5 py-3 text-xs text-slate-500">* Aufenthalt reicht über den Zeitraum hinaus; gezählt sind nur die Nächte innerhalb des Zeitraums.</p>
          )}
        </div>
      )}
    </section>
  );
}
