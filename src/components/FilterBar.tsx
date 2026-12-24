import type { ReactNode } from 'react';
import { Search, X } from 'lucide-react';
import type { BookingFilter } from '../lib/filters';
import type { BookingStatus } from '../lib/types';

export function FilterBar({
  value,
  onChange,
  persons,
  showRange = false,
}: {
  value: BookingFilter;
  onChange: (f: BookingFilter) => void;
  persons: string[];
  showRange?: boolean;
}) {
  const active = Boolean(value.query || value.person || value.status || value.month || value.from || value.to || value.showCancelled);
  const set = (patch: Partial<BookingFilter>) => onChange({ ...value, ...patch });
  return (
    <div className="glass rounded-3xl p-3 sm:p-4">
      <div className="flex flex-col gap-2 lg:flex-row lg:flex-wrap lg:items-end">
        <div className="relative min-w-0 flex-1 lg:min-w-64">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            className="field-input pl-10"
            placeholder="Suche nach Namen, Titel oder Notizen …"
            value={value.query ?? ''}
            onChange={(e) => set({ query: e.target.value })}
            aria-label="Suche"
          />
        </div>
        <select className="field-input lg:w-52" value={value.person ?? ''} onChange={(e) => set({ person: e.target.value })} aria-label="Hauptperson filtern">
          <option value="">Alle Personen</option>
          {persons.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
        <select className="field-input lg:w-40" value={value.status ?? ''} onChange={(e) => set({ status: e.target.value as BookingStatus | 'ohne' | '' })} aria-label="Status filtern">
          <option value="">Alle Status</option>
          <option value="bestaetigt">Bestätigt</option>
          <option value="vorlaeufig">Vorläufig</option>
          <option value="angefragt">Angefragt</option>
          <option value="storniert">Storniert</option>
          <option value="ohne">Ohne Status</option>
        </select>
        {showRange && (
          <>
            <FilterField label="Monat">
              <input type="month" className="field-input lg:w-44" value={value.month ?? ''} onChange={(e) => set({ month: e.target.value, from: '', to: '' })} />
            </FilterField>
            <div className="grid grid-cols-2 gap-2 lg:flex">
              <FilterField label="Von">
                <input type="date" className="field-input lg:w-40" value={value.from ?? ''} onChange={(e) => set({ from: e.target.value, month: '' })} />
              </FilterField>
              <FilterField label="Bis">
                <input type="date" className="field-input lg:w-40" value={value.to ?? ''} onChange={(e) => set({ to: e.target.value, month: '' })} />
              </FilterField>
            </div>
          </>
        )}
        <label className="flex min-h-11 cursor-pointer items-center gap-2 px-2 text-sm text-ice-50">
          <input type="checkbox" className="h-4 w-4 accent-ice-300" checked={Boolean(value.showCancelled)} onChange={(e) => set({ showCancelled: e.target.checked })} />
          Stornierte zeigen
        </label>
        {active && (
          <button className="btn-ghost-light btn-sm min-h-11" onClick={() => onChange({})}>
            <X className="h-3.5 w-3.5" /> Filter zurücksetzen
          </button>
        )}
      </div>
    </div>
  );
}

/** Sichtbare Beschriftung, weil iPhones leere Datumsfelder ganz ohne Text anzeigen. */
function FilterField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block min-w-0">
      <span className="mb-1 block px-1 text-xs font-medium text-ice-100">{label}</span>
      {children}
    </label>
  );
}
