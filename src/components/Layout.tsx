import { useEffect, useState, type ReactNode } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { CalendarDays, Home, ListChecks, LogOut, Mountain, Plus, Settings2, UserCog, WifiOff } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { useBookings } from '../lib/bookings';
import { Background, type BackgroundName } from './Background';

function useOnline() {
  const [online, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  return online;
}

const NAV = [
  { to: '/', label: 'Übersicht', icon: Home, end: true },
  { to: '/kalender', label: 'Kalender', icon: CalendarDays },
  { to: '/aufenthalte', label: 'Aufenthalte', icon: ListChecks },
];

function backgroundFor(path: string): BackgroundName {
  if (path.startsWith('/kalender') || path.startsWith('/aufenthalte')) return 'kalender';
  if (path.startsWith('/verwaltung') || path.startsWith('/konto')) return 'verwaltung';
  return 'dashboard';
}

export function Layout() {
  const { profile, isAdmin, signOut, settings } = useAuth();
  const { openCreate, error } = useBookings();
  const online = useOnline();
  const location = useLocation();

  const navClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition ${isActive ? 'bg-white text-night-900 shadow-lg' : 'text-ice-100 hover:bg-white/10'}`;

  return (
    <div className="min-h-dvh pb-24 md:pb-10">
      <Background name={backgroundFor(location.pathname)} />

      {!online && (
        <div className="sticky top-0 z-40 flex items-center justify-center gap-2 bg-amber-500 px-4 py-2 text-sm font-medium text-white">
          <WifiOff className="h-4 w-4" /> Keine Internetverbindung – Änderungen können gerade nicht gespeichert werden.
        </div>
      )}

      <header className="sticky top-0 z-30 px-3 pt-3 sm:px-6 sm:pt-4">
        <div className="glass-strong mx-auto flex max-w-7xl items-center justify-between gap-3 rounded-full py-2 pl-4 pr-2 sm:pl-6">
          <NavLink to="/" className="flex items-center gap-2.5 text-white">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-ice-100/15 ring-1 ring-white/25">
              <Mountain className="h-5 w-5" />
            </span>
            <span className="leading-tight">
              <span className="block font-display text-xl font-semibold tracking-wide">Davos</span>
              <span className="eyebrow hidden text-[9px] text-ice-300 sm:block">{settings?.apartment_name ?? 'Ferienwohnung'}</span>
            </span>
          </NavLink>

          <nav className="hidden items-center gap-1 md:flex" aria-label="Hauptnavigation">
            {NAV.map((n) => (
              <NavLink key={n.to} to={n.to} end={n.end} className={navClass}>
                <n.icon className="h-4 w-4" /> {n.label}
              </NavLink>
            ))}
            {isAdmin && (
              <NavLink to="/verwaltung" className={navClass}>
                <Settings2 className="h-4 w-4" /> Verwaltung
              </NavLink>
            )}
          </nav>

          <div className="flex items-center gap-1">
            <NavLink to="/konto" className="flex items-center gap-2 rounded-full px-2 py-1.5 text-ice-100 transition hover:bg-white/10 sm:px-3" title="Mein Konto">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-ice-200 text-xs font-bold text-night-900">
                {profile ? `${profile.first_name[0] ?? ''}${profile.last_name[0] ?? ''}` : <UserCog className="h-4 w-4" />}
              </span>
              <span className="hidden text-sm font-medium lg:inline">{profile?.first_name}</span>
            </NavLink>
            <button className="rounded-full p-2.5 text-ice-100 transition hover:bg-white/10" onClick={() => void signOut()} title="Abmelden" aria-label="Abmelden">
              <LogOut className="h-4.5 w-4.5" />
            </button>
          </div>
        </div>
      </header>

      {error && (
        <div className="mx-auto mt-4 max-w-7xl px-3 sm:px-6">
          <div className="rounded-2xl bg-red-600/90 px-4 py-3 text-sm text-white shadow-lg">⚠️ {error}</div>
        </div>
      )}

      <main className="mx-auto max-w-7xl px-3 pt-6 sm:px-6 sm:pt-8">
        <Outlet />
      </main>

      {/* Mobile Navigation */}
      <nav className="glass-strong fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-30 flex items-center justify-around rounded-full px-2 py-1.5 md:hidden" aria-label="Mobile Navigation">
        {NAV.map((n) => (
          <MobileLink key={n.to} to={n.to} end={n.end} icon={<n.icon className="h-5 w-5" />} label={n.label} />
        ))}
        <button
          onClick={() => openCreate()}
          className="-mt-7 flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-ice-100 text-night-900 shadow-xl shadow-night-950/40 ring-4 ring-night-900/60 transition active:scale-95"
          aria-label="Neuer Aufenthalt"
        >
          <Plus className="h-6 w-6" />
        </button>
        {isAdmin ? (
          <MobileLink to="/verwaltung" icon={<Settings2 className="h-5 w-5" />} label="Verwaltung" />
        ) : (
          <MobileLink to="/konto" icon={<UserCog className="h-5 w-5" />} label="Konto" />
        )}
      </nav>
    </div>
  );
}

function MobileLink({ to, icon, label, end }: { to: string; icon: ReactNode; label: string; end?: boolean }) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) => `flex flex-col items-center gap-0.5 rounded-2xl px-0.5 py-1 text-[10px] min-[360px]:px-2.5 font-medium transition ${isActive ? 'text-white' : 'text-ice-300/80'}`}
    >
      {icon}
      {label}
    </NavLink>
  );
}

/** Einheitlicher Seitenkopf */
export function PageHeader({ eyebrow, title, children }: { eyebrow?: string; title: string; children?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="animate-rise">
        {eyebrow && <p className="eyebrow text-ice-300">{eyebrow}</p>}
        <h1 className="mt-1 font-display text-4xl font-semibold text-white drop-shadow sm:text-5xl">{title}</h1>
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </div>
  );
}
