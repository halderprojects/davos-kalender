import { useMemo, useState } from 'react';
import { useBookings } from '../lib/bookings';
import { distinctPersons, filterBookings, type BookingFilter } from '../lib/filters';
import { formatDateCH } from '../lib/shared';
import { CalendarView } from '../components/CalendarView';
import { FilterBar } from '../components/FilterBar';
import { PageHeader } from '../components/Layout';
import { LoadingBlock } from '../components/ui';

export function CalendarPage() {
  const { bookings, loading, openDetail } = useBookings();
  const [filter, setFilter] = useState<BookingFilter>({});
  const filtered = useMemo(() => filterBookings(bookings, filter), [bookings, filter]);
  const persons = useMemo(() => distinctPersons(bookings), [bookings]);
  const searching = Boolean(filter.query || filter.person || filter.status);

  return (
    <div>
      <PageHeader eyebrow="Belegung" title="Kalender" />
      <div className="mb-4">
        <FilterBar value={filter} onChange={setFilter} persons={persons} />
      </div>
      {searching && (
        <div className="glass mb-4 animate-fade-in rounded-3xl p-4 text-white">
          <p className="mb-2 text-sm text-ice-100">
            {filtered.length === 0 ? 'Keine passenden Aufenthalte gefunden.' : `${filtered.length === 1 ? '1 passender Aufenthalt' : `${filtered.length} passende Aufenthalte`} – zum Öffnen anklicken:`}
          </p>
          <div className="flex flex-wrap gap-2">
            {filtered.slice(0, 20).map((b) => (
              <button key={b.id} onClick={() => openDetail(b.id)} className="chip bg-white/90 text-night-900 transition hover:bg-white">
                <span className="h-2 w-2 rounded-full" style={{ background: b.color }} />
                {b.guest_full_name} · {formatDateCH(b.arrival)}
              </button>
            ))}
          </div>
        </div>
      )}
      <section className="glass rounded-[28px] p-3 sm:p-5">
        {loading ? <div className="rounded-3xl bg-white/90"><LoadingBlock /></div> : <CalendarView bookings={filtered} />}
      </section>
      <p className="mt-3 text-center text-xs text-ice-100/70">
        Tipp: Auf einen freien Tag klicken oder mehrere Tage markieren, um einen neuen Aufenthalt anzulegen. Am Smartphone kurz gedrückt halten, zum Blättern nach links oder rechts wischen.
      </p>
    </div>
  );
}
