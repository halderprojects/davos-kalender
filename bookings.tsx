import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { supabase } from './supabase';
import { fetchBookings, fetchProfiles, friendlyError } from './api';
import { useAuth } from './auth';
import type { Booking, Profile } from './types';
import { BookingFormModal, type BookingPrefill } from '../components/BookingFormModal';
import { BookingDetailModal } from '../components/BookingDetailModal';

interface BookingsState {
  bookings: Booking[];
  profiles: Record<string, Profile>;
  loading: boolean;
  error: string | null;
  lastUpdated: Date | null;
  refresh: () => Promise<void>;
  openCreate: (prefill?: BookingPrefill) => void;
  openDetail: (id: string) => void;
  openEdit: (id: string) => void;
  canEdit: (b: Booking) => boolean;
  creatorName: (id: string | null) => string;
}

const Ctx = createContext<BookingsState | null>(null);

export function BookingsProvider({ children }: { children: ReactNode }) {
  const { profile, settings, isAdmin } = useAuth();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [profiles, setProfiles] = useState<Record<string, Profile>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [formState, setFormState] = useState<{ open: boolean; editId: string | null; prefill?: BookingPrefill }>({ open: false, editId: null });
  const [detailId, setDetailId] = useState<string | null>(null);
  const refreshTimer = useRef<number | undefined>(undefined);

  const refresh = useCallback(async () => {
    try {
      const [b, p] = await Promise.all([fetchBookings(), fetchProfiles()]);
      setBookings(b);
      setProfiles(Object.fromEntries(p.map((x) => [x.id, x])));
      setError(null);
      setLastUpdated(new Date());
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
    // Live-Aktualisierung: Änderungen anderer Benutzer erscheinen sofort.
    const channel = supabase
      .channel('bookings-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'bookings' }, () => {
        window.clearTimeout(refreshTimer.current);
        refreshTimer.current = window.setTimeout(() => void refresh(), 300);
      })
      .subscribe();
    // Fallback: beim Zurückkehren in den Tab und bei wiederhergestellter Verbindung neu laden
    const onVisible = () => document.visibilityState === 'visible' && void refresh();
    const onOnline = () => void refresh();
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', onOnline);
    const poll = window.setInterval(() => void refresh(), 120_000);
    return () => {
      void supabase.removeChannel(channel);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', onOnline);
      window.clearInterval(poll);
    };
  }, [refresh]);

  const canEdit = useCallback(
    (b: Booking) => isAdmin || b.created_by === profile?.id || Boolean(settings?.users_can_edit_all),
    [isAdmin, profile, settings],
  );

  const creatorName = useCallback(
    (id: string | null) => {
      if (!id) return 'Unbekannt';
      const p = profiles[id];
      return p ? `${p.first_name} ${p.last_name}` : 'Ehemaliger Benutzer';
    },
    [profiles],
  );

  const value = useMemo<BookingsState>(
    () => ({
      bookings,
      profiles,
      loading,
      error,
      lastUpdated,
      refresh,
      openCreate: (prefill) => setFormState({ open: true, editId: null, prefill }),
      openDetail: (id) => setDetailId(id),
      openEdit: (id) => {
        setDetailId(null);
        setFormState({ open: true, editId: id });
      },
      canEdit,
      creatorName,
    }),
    [bookings, profiles, loading, error, lastUpdated, refresh, canEdit, creatorName],
  );

  const editing = formState.editId ? bookings.find((b) => b.id === formState.editId) ?? null : null;
  const detail = detailId ? bookings.find((b) => b.id === detailId) ?? null : null;

  return (
    <Ctx.Provider value={value}>
      {children}
      {formState.open && (
        <BookingFormModal
          booking={editing}
          prefill={formState.prefill}
          onClose={() => setFormState({ open: false, editId: null })}
          onSaved={(saved) => {
            // Sofort anzeigen (alle Seiten teilen diese Liste), danach mit der Datenbank abgleichen.
            if (saved?.id) {
              setBookings((prev) => {
                const next = prev.some((x) => x.id === saved.id) ? prev.map((x) => (x.id === saved.id ? { ...x, ...saved } : x)) : [...prev, saved];
                return next.sort((a, b) => a.arrival.localeCompare(b.arrival));
              });
            }
            void refresh();
          }}
        />
      )}
      {detail && <BookingDetailModal booking={detail} onClose={() => setDetailId(null)} />}
    </Ctx.Provider>
  );
}

export function useBookings(): BookingsState {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useBookings außerhalb des BookingsProviders');
  return ctx;
}
