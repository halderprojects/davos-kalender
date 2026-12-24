import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BedDouble, CalendarDays, DoorOpen, Luggage, Plus, Sparkles } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { useBookings } from '../lib/bookings';
import { addDays, findFreeGaps, formatDateCH, nightsBetween, nightsLabel, stayOnDay, todayInZurich, weekdayShort } from '../lib/shared';
import { CalendarView } from '../components/CalendarView';
import { DocumentsCard } from '../components/DocumentsCard';
import { LoadingBlock, StatusBadge } from '../components/ui';

function greeting(): string {
  const parts = new Intl.DateTimeFormat('de-CH', { hour: 'numeric', hourCycle: 'h23', timeZone: 'Europe/Zurich' }).formatToParts(new Date());
  const h = Number(parts.find((p) => p.type === 'hour')?.value ?? 12);
  if (h < 11) return 'Guten Morgen';
  if (h < 17) return 'Guten Tag';
  return 'Guten Abend';
}

/** Abstand zu einem künftigen Tag in Worten */
function inDays(from: string, to: string): string {
  const n = nightsBetween(from, to);
  if (n === 1) return 'morgen';
  if (n === 2) return 'übermorgen';
  return `in ${n} Tagen`;
}

function StatCard({ icon, label, value, hint, delay = 0 }: { icon: React.ReactNode; label: string; value: React.ReactNode; hint?: React.ReactNode; delay?: number }) {
  return (
    <div className="glass animate-rise rounded-3xl p-4 text-white sm:p-5 transition hover:-translate-y-0.5" style={{ animationDelay: `${delay}ms` }}>
      <div className="flex items-center gap-2 text-ice-200 [&>svg]:shrink-0">
        {icon}
        <span className="eyebrow text-[9px] sm:text-[11px]">{label}</span>
      </div>
      <div className="mt-2 break-words font-display text-2xl font-semibold leading-tight sm:mt-3 sm:text-3xl">{value}</div>
      {hint && <div className="mt-1 text-xs sm:text-sm text-ice-100/80">{hint}</div>}
    </div>
  );
}

export function DashboardPage() {
  const { profile, isAdmin } = useAuth();
  const { bookings, loading, openCreate, openDetail } = useBookings();
  const today = todayInZurich();
  const monthLabel = new Intl.DateTimeFormat('de-CH', { month: 'long', year: 'numeric', timeZone: 'Europe/Zurich' }).format(new Date());

  const active = useMemo(() => bookings.filter((b) => b.status !== 'storniert'), [bookings]);
  const upcoming = useMemo(() => active.filter((b) => b.arrival > today), [active, today]);
  // Eigener Aufenthalt: man ist selbst Hauptperson oder hat ihn eingetragen. Administratoren tragen oft für andere ein, dort zählt nur der Name.
  const myName = profile ? `${profile.first_name} ${profile.last_name}`.trim().toLowerCase() : '';
  const myNext = upcoming.find((b) => b.guest_full_name.toLowerCase() === myName || (!isAdmin && b.created_by === profile?.id));
  const { current, departingToday } = useMemo(() => stayOnDay(active, today), [active, today]);
  const nextFree = useMemo(() => findFreeGaps(active, today, addDays(today, 365))[0], [active, today]);

  return (
    <div>
      <div className="mb-8 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="animate-rise">
          <p className="eyebrow text-ice-300">{monthLabel}</p>
          <h1 className="mt-1 font-display text-4xl font-semibold text-white drop-shadow sm:text-5xl">
            {greeting()}, {profile?.first_name}
          </h1>
          <p className="mt-2 text-ice-100/85">Willkommen im Belegungskalender der Ferienwohnung in Davos.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className="btn-ice" onClick={() => openCreate()}>
            <Plus className="h-4 w-4" /> Neuen Aufenthalt erstellen
          </button>
          <Link to="/kalender" className="btn-ghost-light ring-1 ring-white/25">
            <CalendarDays className="h-4 w-4" /> Zum Kalender
          </Link>
        </div>
      </div>

      <div className="mb-8 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard
          icon={<BedDouble className="h-4 w-4" />}
          label="Aktuell in der Wohnung"
          delay={0}
          value={current.length ? current.map((c) => c.guest_full_name).join(', ') : 'Frei'}
          hint={
            current.length
              ? current.map((c) => `${formatDateCH(c.arrival).slice(0, 6)} – ${formatDateCH(c.departure)} · ${nightsLabel(nightsBetween(c.arrival, c.departure))}`).join(', ')
              : departingToday.length
                ? `Heute Abreise: ${departingToday.map((d) => d.guest_full_name).join(', ')}`
                : 'Derzeit kein Aufenthalt'
          }
        />
        <StatCard
          icon={<Luggage className="h-4 w-4" />}
          label="Dein nächster Aufenthalt"
          delay={60}
          value={myNext ? inDays(today, myNext.arrival) : '—'}
          hint={
            myNext
              ? `${formatDateCH(myNext.arrival).slice(0, 6)} – ${formatDateCH(myNext.departure)}${myNext.guest_full_name.toLowerCase() === myName ? '' : ` · ${myNext.guest_full_name}`}`
              : 'Noch keiner geplant'
          }
        />
        <StatCard
          icon={<Sparkles className="h-4 w-4" />}
          label="Bevorstehend"
          delay={120}
          value={upcoming.length}
          hint={upcoming[0] ? `Nächste Anreise: ${formatDateCH(upcoming[0].arrival)}` : 'Keine geplant'}
        />
        <StatCard
          icon={<DoorOpen className="h-4 w-4" />}
          label="Nächste freie Zeit"
          delay={180}
          value={nextFree ? `ab ${formatDateCH(nextFree.from).slice(0, 6)}` : '—'}
          hint={nextFree ? (nextFree.to >= addDays(today, 365) ? 'unbegrenzt frei' : `${nightsLabel(nextFree.nights)} frei`) : 'Das ganze Jahr belegt'}
        />
      </div>

      <DocumentsCard />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        {/* Nur einblenden: Beim Vergrössern (animate-rise) würde FullCalendar zu schmale Balken messen. */}
        <section className="glass animate-fade-in rounded-[28px] p-3 sm:p-5" aria-label="Kalender">
          {loading ? <div className="rounded-3xl bg-white/90"><LoadingBlock label="Kalender wird geladen …" /></div> : <CalendarView bookings={bookings} />}
        </section>

        <aside className="glass animate-rise self-start rounded-[28px] p-5 text-white">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-2xl font-semibold">Nächste Aufenthalte</h2>
            <Link to="/aufenthalte" className="rounded-full p-2 text-ice-200 transition hover:bg-white/10" aria-label="Alle Aufenthalte">
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
          {loading ? (
            <p className="text-sm text-ice-100/70">Wird geladen …</p>
          ) : upcoming.length === 0 && current.length === 0 ? (
            <p className="text-sm text-ice-100/80">Es sind keine Aufenthalte geplant.</p>
          ) : (
            <ul className="space-y-2.5">
              {[...current, ...upcoming].slice(0, 6).map((b) => (
                <li key={b.id}>
                  <button
                    onClick={() => openDetail(b.id)}
                    className="group flex w-full items-center gap-3 rounded-2xl bg-white/8 p-3 text-left ring-1 ring-white/10 transition hover:bg-white/15"
                  >
                    <div className="flex w-12 shrink-0 flex-col items-center rounded-xl bg-white/90 py-1.5 text-night-900">
                      <span className="text-[10px] font-semibold uppercase text-slate-500">{weekdayShort(b.arrival)}</span>
                      <span className="text-lg font-bold leading-none">{b.arrival.slice(8, 10)}</span>
                      <span className="text-[10px] text-slate-500">{new Intl.DateTimeFormat('de-CH', { month: 'short', timeZone: 'UTC' }).format(new Date(b.arrival))}</span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="break-words font-semibold">{b.title}</p>
                      <p className="break-words text-xs text-ice-100/80">{b.guest_full_name}</p>
                      <p className="text-xs text-ice-100/80">
                        {formatDateCH(b.arrival)} – {formatDateCH(b.departure)} · {nightsLabel(nightsBetween(b.arrival, b.departure))}
                      </p>
                      {b.arrival <= today && <span className="mt-1 inline-block text-[11px] font-semibold text-emerald-300">● gerade vor Ort</span>}
                    </div>
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: b.color }} />
                  </button>
                </li>
              ))}
            </ul>
          )}
          {upcoming[0] && (
            <div className="mt-4 rounded-2xl bg-white/90 p-3 text-night-900">
              <p className="text-xs text-slate-500">Nächste Anreise</p>
              <p className="break-words font-semibold">{upcoming[0].guest_full_name}</p>
              <div className="mt-1 flex items-center justify-between">
                <span className="text-sm">{inDays(today, upcoming[0].arrival)}</span>
                <StatusBadge status={upcoming[0].status} />
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
