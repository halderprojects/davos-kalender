import { useMemo, useState } from 'react';
import { CalendarPlus, DoorOpen, ListChecks, Plus } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { useBookings } from '../lib/bookings';
import { downloadIcs } from '../lib/download';
import { distinctPersons, filterBookings, type BookingFilter } from '../lib/filters';
import { addDays, findFreeGaps, formatDateCH, nightsBetween, nightsLabel, todayInZurich, weekdayShort } from '../lib/shared';
import { FilterBar } from '../components/FilterBar';
import { PageHeader } from '../components/Layout';
import { EmptyState, LoadingBlock, StatusBadge } from '../components/ui';

const RANGE_OPTIONS = [
  { months: 3, label: '3 Monate' },
  { months: 6, label: '6 Monate' },
  { months: 12, label: '12 Monate' },
];

export function StaysPage() {
  const { settings } = useAuth();
  const { bookings, loading, openDetail, openCreate, creatorName } = useBookings();
  const today = todayInZurich();
  const [filter, setFilter] = useState<BookingFilter>({ from: today });
  const [rangeMonths, setRangeMonths] = useState(6);
  const filtered = useMemo(() => filterBookings(bookings, filter), [bookings, filter]);
  const persons = useMemo(() => distinctPersons(bookings), [bookings]);

  const rangeEnd = addDays(today, Math.round(rangeMonths * 30.44));
  const gaps = useMemo(() => findFreeGaps(bookings, today, rangeEnd), [bookings, today, rangeEnd]);
  const totalNights = nightsBetween(today, rangeEnd);
  const freeNights = gaps.reduce((s, g) => s + g.nights, 0);
  const occupiedPct = totalNights ? Math.round(((totalNights - freeNights) / totalNights) * 100) : 0;

  return (
    <div>
      <PageHeader eyebrow="Übersicht" title="Aufenthalte">
        <button className="btn-ice" onClick={() => openCreate()}>
          <Plus className="h-4 w-4" /> Neuer Aufenthalt
        </button>
      </PageHeader>

      <div className="mb-5">
        <FilterBar value={filter} onChange={setFilter} persons={persons} showRange />
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <section className="panel-light overflow-hidden" aria-label="Liste der Aufenthalte">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <h2 className="card-title">{filtered.length} Aufenthalte</h2>
            {filter.from === today && !filter.to && !filter.month && <span className="text-xs text-slate-500">ab heute</span>}
          </div>
          {loading ? (
            <LoadingBlock />
          ) : filtered.length === 0 ? (
            <EmptyState icon={<ListChecks className="h-6 w-6" />} title="Keine Aufenthalte gefunden" text="Passe die Filter an oder lege einen neuen Aufenthalt an." />
          ) : (
            <ul className="divide-y divide-slate-100">
              {filtered.map((b) => {
                const isNow = b.arrival <= today && today < b.departure && b.status !== 'storniert';
                return (
                  <li key={b.id} className="group flex items-center gap-2 px-4 sm:gap-4 sm:px-5 py-4 transition hover:bg-ice-50">
                    <button onClick={() => openDetail(b.id)} className="flex min-w-0 flex-1 items-center gap-4 text-left">
                      <span className="min-h-12 w-1.5 shrink-0 self-stretch rounded-full" style={{ background: b.color }} />
                      <div className="flex min-w-0 flex-1 flex-col items-start gap-2 sm:flex-row sm:items-center sm:gap-4">
                        <div className="w-full min-w-0 sm:flex-1">
                          <p className="break-words font-semibold text-night-900">
                            {b.title}
                            {isNow && <span className="ml-2 chip bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200">aktuell</span>}
                          </p>
                          <p className="text-sm text-slate-600">
                            {weekdayShort(b.arrival)} {formatDateCH(b.arrival)} – {weekdayShort(b.departure)} {formatDateCH(b.departure)} ·{' '}
                            {nightsLabel(nightsBetween(b.arrival, b.departure))}
                          </p>
                          <p className="break-words text-xs text-slate-400">
                            Hauptperson: {b.guest_full_name} · erstellt von {creatorName(b.created_by)}
                          </p>
                        </div>
                        <StatusBadge status={b.status} />
                      </div>
                    </button>
                    <button
                      className="shrink-0 rounded-full p-2 text-slate-400 transition hover:bg-white hover:text-night-700"
                      title="In Outlook übernehmen (.ics)"
                      aria-label="In Outlook übernehmen"
                      onClick={() => downloadIcs(b, settings?.apartment_name)}
                    >
                      <CalendarPlus className="h-4.5 w-4.5" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <aside className="panel-light self-start p-5" aria-label="Freie und belegte Zeiträume">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="card-title">Belegung</h2>
            <select className="field-input w-auto py-1.5 text-sm" value={rangeMonths} onChange={(e) => setRangeMonths(Number(e.target.value))} aria-label="Zeitraum">
              {RANGE_OPTIONS.map((o) => (
                <option key={o.months} value={o.months}>
                  nächste {o.label}
                </option>
              ))}
            </select>
          </div>
          <div className="mb-1 flex justify-between text-xs text-slate-500">
            <span>{occupiedPct}% belegt</span>
            <span>{nightsLabel(freeNights)} frei</span>
          </div>
          <div className="mb-5 h-2.5 overflow-hidden rounded-full bg-ice-100">
            <div className="h-full rounded-full bg-gradient-to-r from-night-700 to-night-600 transition-all" style={{ width: `${occupiedPct}%` }} />
          </div>
          <p className="mb-2 text-sm font-semibold text-night-900">Freie Zeiträume</p>
          {gaps.length === 0 ? (
            <p className="text-sm text-slate-500">Im gewählten Zeitraum ist alles belegt.</p>
          ) : (
            <ul className="space-y-2">
              {gaps.map((g) => (
                <li key={g.from}>
                  <button
                    onClick={() => openCreate({ arrival: g.from, departure: g.nights > 7 ? addDays(g.from, 7) : g.to })}
                    className="flex w-full items-center gap-3 rounded-2xl border border-slate-200 p-3 text-left transition hover:border-night-600 hover:bg-ice-50"
                    title="Klicken, um hier einen Aufenthalt anzulegen"
                  >
                    <DoorOpen className="h-4.5 w-4.5 shrink-0 text-emerald-600" />
                    <span className="min-w-0 flex-1 text-sm">
                      <span className="block font-medium text-night-900">
                        {formatDateCH(g.from)} – {g.to >= rangeEnd ? 'offen' : formatDateCH(g.to)}
                      </span>
                      <span className="text-slate-500">{nightsLabel(g.nights)} frei</span>
                    </span>
                    <Plus className="h-4 w-4 text-slate-400" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </aside>
      </div>
    </div>
  );
}
