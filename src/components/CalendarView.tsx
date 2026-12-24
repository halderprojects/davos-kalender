import { useEffect, useMemo, useRef, useState } from 'react';
import FullCalendar from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/daygrid';
import listPlugin from '@fullcalendar/list';
import interactionPlugin from '@fullcalendar/interaction';
import deLocale from '@fullcalendar/core/locales/de';
import type { DateSelectArg, DatesSetArg, DayCellContentArg, EventClickArg, EventContentArg, EventMountArg } from '@fullcalendar/core';
import { CalendarDays, ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { useBookings } from '../lib/bookings';
import { addDays, formatDateCH, statusLabel, todayInZurich } from '../lib/shared';
import type { Booking } from '../lib/types';
import { segmentDays, toEvents } from './calendarLayout';
import { useSwipe } from './useSwipe';
import { YearView } from './YearView';
import './calendar.css';

export type CalendarViewName = 'year' | 'dayGridMonth' | 'dayGridWeek' | 'dayGridDay' | 'listMonth';

const VIEWS: { id: CalendarViewName; label: string }[] = [
  { id: 'year', label: 'Jahr' },
  { id: 'dayGridMonth', label: 'Monat' },
  { id: 'dayGridWeek', label: 'Woche' },
  { id: 'dayGridDay', label: 'Tag' },
  { id: 'listMonth', label: 'Agenda' },
];

const VIEW_KEY = 'davos.calendarView';

/** Merkt sich am Balkenstück, wie viele Tage es breit ist und ob es mit der Abreise endet. */
function markSegment(arg: EventMountArg) {
  const from = arg.el.closest<HTMLElement>('.fc-daygrid-day')?.dataset.date;
  if (!from || arg.event.extendedProps.rest) return;
  const { departure } = arg.event.extendedProps.booking as Booking;
  const days = segmentDays(from, departure, arg.view.type);
  const last = addDays(from, days);
  arg.el.classList.add('stay-segment');
  arg.el.style.setProperty('--stay-days', String(days));
  // Endet das Stück am Zeilenrand, übernimmt das Reststück der nächsten Zeile den Abreisetag.
  const rowEnds = arg.view.type === 'dayGridDay' || new Date(last).getUTCDay() === 1;
  if (last === departure && !rowEnds) arg.el.classList.add('stay-departs');
}

function renderEvent(arg: EventContentArg) {
  const b = arg.event.extendedProps.booking as Booking;
  if (arg.view.type.startsWith('list')) {
    return (
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
        <span className="font-semibold text-night-900">Aufenthalt: {b.guest_full_name}</span>
        <span className="text-sm text-slate-500">
          {formatDateCH(b.arrival)} – {formatDateCH(b.departure)}
        </span>
        {b.status && <span className="text-xs font-medium text-slate-500">Status: {statusLabel(b.status)}</span>}
      </div>
    );
  }
  const tooltip = `${b.guest_full_name} · ${formatDateCH(b.arrival)} – ${formatDateCH(b.departure)}${b.status ? ` · ${statusLabel(b.status)}` : ''}`;
  if (arg.event.extendedProps.rest) {
    return (
      <div className="stay-rest-bar" style={{ background: arg.backgroundColor }} title={tooltip}>
        <div className="truncate text-[0.78rem] font-semibold leading-snug">{arg.view.type === 'dayGridDay' ? `Abreise ${b.guest_full_name}` : '\u00a0'}</div>
      </div>
    );
  }
  const large = arg.view.type === 'dayGridDay' || arg.view.type === 'dayGridWeek';
  return (
    <div className={`overflow-hidden ${large ? 'px-1 py-1' : ''}`} title={tooltip}>
      <div className="truncate text-[0.78rem] font-semibold leading-snug">{b.guest_full_name}</div>
      {large && (
        <div className="truncate text-[0.72rem] opacity-90">
          {formatDateCH(b.arrival)} – {formatDateCH(b.departure)}
          {b.status ? ` · ${statusLabel(b.status)}` : ''}
        </div>
      )}
    </div>
  );
}

export function CalendarView({ bookings, height = 'auto', initialView }: { bookings: Booking[]; height?: 'auto' | number; initialView?: CalendarViewName }) {
  const { openCreate, openDetail } = useBookings();
  const ref = useRef<FullCalendar>(null);
  const [title, setTitle] = useState('');
  const [view, setView] = useState<CalendarViewName>(() => {
    const saved = (typeof localStorage !== 'undefined' && localStorage.getItem(VIEW_KEY)) as CalendarViewName | null;
    return initialView ?? (saved && VIEWS.some((v) => v.id === saved) ? saved : 'dayGridMonth');
  });
  const [currentDate, setCurrentDate] = useState(todayInZurich());
  const events = useMemo(() => bookings.flatMap((b) => toEvents(b, view)), [bookings, view]);
  const isYear = view === 'year';
  const year = Number(currentDate.slice(0, 4));

  // Belegte Tage für dezente Markierung
  const occupied = useMemo(() => {
    const set = new Set<string>();
    for (const b of bookings) {
      if (b.status === 'storniert') continue;
      for (let d = b.arrival; d < b.departure; d = addDays(d, 1)) set.add(d);
    }
    return set;
  }, [bookings]);

  const api = () => ref.current?.getApi();

  // In der Jahresansicht ist FullCalendar nicht geladen, dort zählt nur das Datum.
  const goTo = (date: string) => {
    setCurrentDate(date);
    api()?.gotoDate(date);
  };
  const step = (direction: 'prev' | 'next') => {
    if (isYear) {
      const target = year + (direction === 'next' ? 1 : -1);
      goTo(target === Number(todayInZurich().slice(0, 4)) ? todayInZurich() : `${target}-01-01`);
    } else if (direction === 'next') api()?.next();
    else api()?.prev();
  };
  const showView = (next: CalendarViewName) => {
    if (next !== 'year') api()?.changeView(next);
    setView(next);
  };
  const swipe = useSwipe(step);

  useEffect(() => {
    try {
      localStorage.setItem(VIEW_KEY, view);
    } catch {
      /* ignorieren */
    }
  }, [view]);

  const onSelect = (sel: DateSelectArg) => {
    const arrival = sel.startStr.slice(0, 10);
    // FullCalendar liefert das Ende exklusiv → letzter markierter Tag = Abreisetag
    let departure = addDays(sel.endStr.slice(0, 10), -1);
    if (departure <= arrival) departure = addDays(arrival, 1);
    api()?.unselect();
    openCreate({ arrival, departure });
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Eigene Werkzeugleiste */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="mr-auto flex items-center gap-2">
          <div className="flex items-center rounded-full bg-white p-1 shadow-sm ring-1 ring-slate-200">
            <button className="rounded-full p-2 text-night-800 transition hover:bg-ice-100" onClick={() => step('prev')} aria-label="Zurück">
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button className="rounded-full px-3 py-1.5 text-sm font-semibold text-night-800 transition hover:bg-ice-100" onClick={() => goTo(todayInZurich())}>
              Heute
            </button>
            <button className="rounded-full p-2 text-night-800 transition hover:bg-ice-100" onClick={() => step('next')} aria-label="Weiter">
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          <h2 className="ml-1 font-display text-2xl font-semibold capitalize text-white drop-shadow sm:text-3xl">{isYear ? year : title}</h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="relative flex items-center" title="Datum direkt auswählen">
            <CalendarDays className="pointer-events-none absolute left-3 h-4 w-4 text-slate-400" />
            <input
              type="date"
              aria-label="Datum auswählen"
              className="rounded-full border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-night-800 shadow-sm focus:border-night-600 focus:outline-none focus:ring-4 focus:ring-ice-200"
              value={currentDate}
              onChange={(e) => e.target.value && goTo(e.target.value)}
            />
          </label>
          <div className="flex w-full rounded-full bg-white p-1 shadow-sm ring-1 ring-slate-200 sm:w-auto" role="tablist" aria-label="Ansicht">
            {VIEWS.map((v) => (
              <button
                key={v.id}
                role="tab"
                aria-selected={view === v.id}
                className={`flex-auto rounded-full px-1.5 py-1.5 text-sm font-semibold transition sm:px-4 ${view === v.id ? 'bg-night-800 text-white shadow' : 'text-night-800 hover:bg-ice-100'}`}
                onClick={() => showView(v.id)}
              >
                {v.label}
              </button>
            ))}
          </div>
          <button className="btn-primary hidden sm:inline-flex" onClick={() => openCreate()}>
            <Plus className="h-4 w-4" /> Neuer Aufenthalt
          </button>
        </div>
      </div>

      <div className="calendar-swipe rounded-3xl bg-white/90 p-2 shadow-xl shadow-night-950/20 sm:p-4" {...swipe}>
        {isYear ? (
          <YearView
            year={year}
            today={todayInZurich()}
            bookings={bookings}
            onOpenMonth={(first) => {
              setCurrentDate(first);
              setView('dayGridMonth');
            }}
            onOpenBooking={openDetail}
            onCreate={(date) => openCreate({ arrival: date, departure: addDays(date, 1) })}
          />
        ) : (
          <FullCalendar
            ref={ref}
            plugins={[dayGridPlugin, listPlugin, interactionPlugin]}
            locale={deLocale}
            timeZone="Europe/Zurich"
            initialView={view}
            initialDate={currentDate}
            headerToolbar={false}
            height={height}
            firstDay={1}
            fixedWeekCount={false}
            dayMaxEvents={4}
            selectable
            selectMirror
            longPressDelay={350}
            selectLongPressDelay={350}
            select={onSelect}
            events={events}
            eventContent={renderEvent}
            eventClick={(arg: EventClickArg) => {
              arg.jsEvent.preventDefault();
              openDetail((arg.event.extendedProps.booking as Booking).id);
            }}
            eventDidMount={markSegment}
            eventOrder="start,rank,title"
            dayCellClassNames={(arg: DayCellContentArg) => {
              const d = arg.date.toISOString().slice(0, 10);
              return occupied.has(d) ? ['is-occupied'] : [];
            }}
            datesSet={(arg: DatesSetArg) => {
              setTitle(arg.view.title);
              const mid = new Date((arg.view.currentStart.getTime() + arg.view.currentEnd.getTime()) / 2);
              setCurrentDate(arg.view.type === 'dayGridDay' ? arg.view.currentStart.toISOString().slice(0, 10) : mid.toISOString().slice(0, 10));
            }}
            noEventsText="Keine Aufenthalte in diesem Zeitraum"
            views={{
              dayGridWeek: { dayHeaderFormat: { weekday: 'short', day: 'numeric', month: 'numeric' } },
              dayGridDay: { dayHeaderFormat: { weekday: 'long', day: 'numeric', month: 'long' } },
              listMonth: { listDayFormat: { weekday: 'long', day: 'numeric', month: 'long' }, listDaySideFormat: false },
            }}
            buttonText={{ today: 'Heute' }}
          />
        )}
      </div>
    </div>
  );
}
