import { useMemo, type MouseEvent } from 'react';
import { formatDateCH } from '../lib/shared';
import type { Booking } from '../lib/types';
import { occupancyByDay, type DayHalves } from './calendarLayout';

const WEEKDAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
const MONTH_NAME = new Intl.DateTimeFormat('de-CH', { month: 'long', timeZone: 'UTC' });

const iso = (year: number, month: number, day: number) => new Date(Date.UTC(year, month, day)).toISOString().slice(0, 10);

function dayBackground({ morning, evening }: DayHalves): string | undefined {
  if (!morning && !evening) return undefined;
  if (morning && evening && morning.id === evening.id) return morning.color;
  // Wechseltag: schmaler weisser Spalt zwischen Abreise (links) und Anreise (rechts)
  return `linear-gradient(90deg, ${morning?.color ?? 'transparent'} 46%, white 46%, white 54%, ${evening?.color ?? 'transparent'} 54%)`;
}

function dayLabel(date: string, { morning, evening }: DayHalves): string {
  const day = formatDateCH(date);
  if (morning && evening && morning.id === evening.id) return `${day}: ${morning.guest_full_name}`;
  const parts = [morning && `Abreise ${morning.guest_full_name}`, evening && `Anreise ${evening.guest_full_name}`].filter(Boolean);
  return `${day}: ${parts.length ? parts.join(', ') : 'frei'}`;
}

export function YearView({
  year,
  today,
  bookings,
  onOpenMonth,
  onOpenBooking,
  onCreate,
}: {
  year: number;
  today: string;
  bookings: Booking[];
  onOpenMonth: (firstDay: string) => void;
  onOpenBooking: (id: string) => void;
  onCreate: (date: string) => void;
}) {
  const days = useMemo(() => occupancyByDay(bookings, `${year}-01-01`, `${year}-12-31`), [bookings, year]);

  const onDayClick = (e: MouseEvent<HTMLButtonElement>, date: string, { morning, evening }: DayHalves) => {
    if (!evening) {
      const box = e.currentTarget.getBoundingClientRect();
      const leftHalf = e.clientX < box.left + box.width / 2;
      if (morning && leftHalf) onOpenBooking(morning.id);
      else onCreate(date);
      return;
    }
    const box = e.currentTarget.getBoundingClientRect();
    onOpenBooking(morning && e.clientX < box.left + box.width / 2 ? morning.id : evening.id);
  };

  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(225px,1fr))] gap-x-6 gap-y-5 p-2">
      {Array.from({ length: 12 }, (_, month) => {
        const first = iso(year, month, 1);
        const offset = (new Date(first).getUTCDay() + 6) % 7;
        const count = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
        const name = MONTH_NAME.format(new Date(first));
        return (
          <section key={month} aria-label={`${name} ${year}`}>
            <button
              className="mb-1 rounded-lg px-1.5 py-0.5 font-display text-xl font-semibold text-night-900 transition hover:bg-ice-100"
              onClick={() => onOpenMonth(first)}
              title={`${name} öffnen`}
            >
              {name}
            </button>
            <div className="grid grid-cols-7 gap-y-1 text-center">
              {WEEKDAYS.map((w) => (
                <span key={w} className="pb-0.5 text-[10px] font-semibold uppercase text-slate-500">
                  {w}
                </span>
              ))}
              {Array.from({ length: count }, (_, i) => {
                const date = iso(year, month, i + 1);
                const halves = days.get(date) ?? {};
                const full = Boolean(halves.morning && halves.evening);
                return (
                  <button
                    key={date}
                    data-day={date}
                    className={`relative flex h-8 items-center justify-center text-xs font-semibold transition hover:brightness-110 ${full ? 'text-white' : 'text-night-900 hover:bg-ice-100'}`}
                    style={{ gridColumnStart: i === 0 ? offset + 1 : undefined, background: dayBackground(halves) }}
                    title={dayLabel(date, halves)}
                    aria-label={dayLabel(date, halves)}
                    aria-current={date === today ? 'date' : undefined}
                    onClick={(e) => onDayClick(e, date, halves)}
                  >
                    <DayNumber day={i + 1} halves={halves} isToday={date === today} />
                  </button>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}

/** Auf halb gefüllten Tagen und am heutigen Tag liegt die Zahl auf einem Kreis, damit sie lesbar bleibt. */
function DayNumber({ day, halves, isToday }: { day: number; halves: DayHalves; isToday: boolean }) {
  const split = halves.morning?.id !== halves.evening?.id;
  const style = isToday ? 'bg-night-800 text-white ring-2 ring-white' : split ? 'bg-white/90 text-night-900' : '';
  return <span className={`flex h-5.5 w-5.5 items-center justify-center rounded-full ${style}`}>{day}</span>;
}
