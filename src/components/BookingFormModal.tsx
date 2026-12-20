import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CalendarRange, Moon, RotateCcw, UserRound } from 'lucide-react';
import { createBooking, findOverlaps, friendlyError, updateBooking } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useBookings } from '../lib/bookings';
import {
  addDays,
  findOverlaps as findLocalOverlaps,
  formatDateCH,
  nightsBetween,
  nightsLabel,
  normalizeName,
  todayInZurich,
  validateDateRange,
  validatePersonName,
} from '../lib/shared';
import type { Booking, BookingInput, BookingStatus } from '../lib/types';
import { Alert, COLOR_OPTIONS, ConfirmDialog, Modal, Spinner, STATUS_OPTIONS, useToast } from './ui';
import { RecipientPicker, useNotificationSetup, useSendAfterSave } from './RecipientPicker';

export interface BookingPrefill {
  arrival?: string;
  departure?: string;
}

interface FormValues {
  title: string;
  arrival: string;
  departure: string;
  firstName: string;
  lastName: string;
  notes: string;
  status: BookingStatus | '';
  color: string;
}

type Errors = Partial<Record<keyof FormValues | 'general', string>>;

function draftKey(id: string | null) {
  return `davos.draft.${id ?? 'neu'}`;
}

function fromBooking(b: Booking): FormValues {
  return {
    title: b.title,
    arrival: b.arrival,
    departure: b.departure,
    firstName: b.guest_first_name,
    lastName: b.guest_last_name,
    notes: b.notes ?? '',
    status: b.status ?? '',
    color: b.color,
  };
}

export function BookingFormModal({
  booking,
  prefill,
  onClose,
  onSaved,
}: {
  booking: Booking | null;
  prefill?: BookingPrefill;
  onClose: () => void;
  onSaved: (saved?: Booking) => void;
}) {
  const toast = useToast();
  const { profile } = useAuth();
  const { bookings, refresh } = useBookings();
  const isEdit = Boolean(booking);
  const initial = useMemo<FormValues>(() => {
    if (booking) return fromBooking(booking);
    const arrival = prefill?.arrival ?? todayInZurich();
    return {
      title: '',
      arrival,
      departure: prefill?.departure ?? addDays(arrival, 1),
      firstName: '',
      lastName: '',
      notes: '',
      status: 'bestaetigt',
      color: COLOR_OPTIONS[0].value,
    };
  }, [booking, prefill]);

  const [values, setValues] = useState<FormValues>(initial);
  const [errors, setErrors] = useState<Errors>({});
  const [touched, setTouched] = useState<Partial<Record<keyof FormValues, boolean>>>({});
  const [saving, setSaving] = useState(false);
  const [restored, setRestored] = useState(false);
  const [overlapConfirmed, setOverlapConfirmed] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const firstFieldRef = useRef<HTMLInputElement>(null);
  const notify = useNotificationSetup(isEdit ? 'update' : 'create');
  const sendAfterSave = useSendAfterSave();

  // Entwurf wiederherstellen (keine verlorenen Eingaben)
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(draftKey(booking?.id ?? null));
      if (raw) {
        const saved = JSON.parse(raw) as { values: FormValues; base?: string };
        if (!booking || saved.base === booking.updated_at) {
          setValues(saved.values);
          setRestored(true);
        }
      }
    } catch {
      /* ignorieren */
    }
    window.setTimeout(() => firstFieldRef.current?.focus(), 50);
  }, [booking]);

  const dirty = JSON.stringify(values) !== JSON.stringify(initial);

  useEffect(() => {
    try {
      if (dirty) sessionStorage.setItem(draftKey(booking?.id ?? null), JSON.stringify({ values, base: booking?.updated_at }));
      else sessionStorage.removeItem(draftKey(booking?.id ?? null));
    } catch {
      /* ignorieren */
    }
  }, [values, dirty, booking]);

  // Warnung beim Schließen/Neuladen des Tabs mit ungespeicherten Änderungen
  useEffect(() => {
    if (!dirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [dirty]);

  const set = <K extends keyof FormValues>(key: K, v: FormValues[K]) => {
    setValues((prev) => {
      const next = { ...prev, [key]: v };
      // Abreise automatisch nachziehen, wenn Anreise darüber hinaus verschoben wird
      if (key === 'arrival' && typeof v === 'string' && v && next.departure && next.departure <= v) next.departure = addDays(v, 1);
      return next;
    });
    if (key === 'arrival' || key === 'departure') setOverlapConfirmed(false);
  };

  const nameCheck = validatePersonName(values.firstName, values.lastName);
  const dateError = validateDateRange(values.arrival, values.departure);
  const nights = !dateError ? nightsBetween(values.arrival, values.departure) : 0;
  const autoTitle = nameCheck.ok ? `Aufenthalt ${nameCheck.fullName}` : 'Aufenthalt';

  const localOverlaps = useMemo(() => {
    if (dateError || values.status === 'storniert') return [];
    return findLocalOverlaps({ id: booking?.id, arrival: values.arrival, departure: values.departure, status: values.status || null }, bookings);
  }, [bookings, values.arrival, values.departure, values.status, booking, dateError]);

  function validate(): Errors {
    const e: Errors = {};
    if (!nameCheck.ok) {
      if (nameCheck.errors.firstName) e.firstName = nameCheck.errors.firstName;
      if (nameCheck.errors.lastName) e.lastName = nameCheck.errors.lastName;
      e.general = nameCheck.errors.general;
    }
    if (dateError) e.departure = dateError;
    if (values.title.length > 120) e.title = 'Der Titel darf höchstens 120 Zeichen lang sein.';
    if (values.notes.length > 2000) e.notes = 'Notizen dürfen höchstens 2000 Zeichen lang sein.';
    return e;
  }

  const liveErrors = validate();
  const show = (k: keyof FormValues) => (touched[k] || errors[k] ? liveErrors[k] : undefined);

  function discardDraft() {
    try {
      sessionStorage.removeItem(draftKey(booking?.id ?? null));
    } catch {
      /* ignorieren */
    }
  }

  function requestClose() {
    if (dirty && !saving) setConfirmDiscard(true);
    else {
      discardDraft();
      onClose();
    }
  }

  async function submit() {
    const e = validate();
    setErrors(e);
    setTouched({ firstName: true, lastName: true, arrival: true, departure: true, title: true });
    if (Object.keys(e).length) {
      toast.error('Bitte Eingaben prüfen', e.general ?? e.departure ?? 'Einige Felder sind ungültig.');
      return;
    }
    if (notify.selection.enabled && !notify.selection.recipientIds.length && !notify.selection.manualEmails.length) {
      toast.error('Keine Empfänger ausgewählt', 'Bitte Empfänger wählen oder die E-Mail-Benachrichtigung deaktivieren.');
      return;
    }
    if (localOverlaps.length > 0 && !overlapConfirmed) {
      toast.warning('Zeitraum bereits belegt', 'Bitte bestätige im Formular, dass du den Zeitraum trotzdem doppelt belegen möchtest.');
      return;
    }
    setSaving(true);
    try {
      // Serverseitige Überschneidungsprüfung mit aktuellem Datenbankstand
      if (values.status !== 'storniert') {
        const overlaps = await findOverlaps(values.arrival, values.departure, booking?.id);
        if (overlaps.length && !overlapConfirmed) {
          setSaving(false);
          setErrors({ general: 'overlap' });
          void refresh();
          toast.warning('Zeitraum bereits belegt', 'Bitte bestätige die Überschneidung, um trotzdem zu speichern.');
          return;
        }
      }
      const input: BookingInput = {
        title: normalizeName(values.title) || autoTitle,
        arrival: values.arrival,
        departure: values.departure,
        guest_first_name: nameCheck.firstName,
        guest_last_name: nameCheck.lastName,
        notes: values.notes.trim() || null,
        status: values.status || null,
        color: values.color,
      };
      const res = booking ? await updateBooking(booking.id, input) : await createBooking(input);
      discardDraft();
      toast.success(isEdit ? 'Änderungen gespeichert' : 'Aufenthalt erstellt', `${input.guest_first_name} ${input.guest_last_name}, ${formatDateCH(input.arrival)} – ${formatDateCH(input.departure)}`);
      onSaved(res?.booking);
      onClose();
      await sendAfterSave(res.history_id, notify.selection);
    } catch (err) {
      toast.error('Speichern fehlgeschlagen', friendlyError(err));
      setSaving(false);
    }
  }

  return (
    <>
      <Modal
        open
        onClose={requestClose}
        size="lg"
        title={isEdit ? 'Aufenthalt bearbeiten' : 'Neuer Aufenthalt'}
        subtitle={isEdit ? `Zuletzt geändert am ${new Date(booking!.updated_at).toLocaleString('de-CH', { timeZone: 'Europe/Zurich' })}` : `Eingetragen von ${profile?.first_name} ${profile?.last_name}`}
        footer={
          <>
            <button className="btn-ghost" onClick={requestClose} disabled={saving}>
              Abbrechen
            </button>
            <button className="btn-primary min-w-36" onClick={submit} disabled={saving}>
              {saving ? <Spinner className="h-4 w-4" label="Speichern …" /> : isEdit ? 'Änderungen speichern' : 'Aufenthalt speichern'}
            </button>
          </>
        }
      >
        <form
          className="space-y-5"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
          noValidate
        >
          {restored && (
            <div className="flex items-center justify-between gap-3 rounded-xl bg-ice-100 px-3.5 py-2.5 text-sm text-night-800">
              <span className="flex items-center gap-2">
                <RotateCcw className="h-4 w-4" /> Ein nicht gespeicherter Entwurf wurde wiederhergestellt.
              </span>
              <button
                type="button"
                className="text-xs font-semibold underline"
                onClick={() => {
                  setValues(initial);
                  setRestored(false);
                }}
              >
                Verwerfen
              </button>
            </div>
          )}

          {/* Hauptperson */}
          <fieldset>
            <legend className="mb-2 flex items-center gap-2 text-sm font-semibold text-night-900">
              <UserRound className="h-4 w-4 text-night-600" /> Hauptperson <span className="font-normal text-slate-500">(vollständiger Vor- und Nachname)</span>
            </legend>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="field-label" htmlFor="bf-first">
                  Vorname *
                </label>
                <input
                  id="bf-first"
                  ref={firstFieldRef}
                  className={`field-input ${show('firstName') ? 'invalid' : ''}`}
                  value={values.firstName}
                  autoComplete="off"
                  onChange={(e) => set('firstName', e.target.value)}
                  onBlur={() => {
                    setTouched((t) => ({ ...t, firstName: true }));
                    set('firstName', normalizeName(values.firstName));
                  }}
                  placeholder="z.B. Max"
                  aria-invalid={Boolean(show('firstName'))}
                />
                {show('firstName') && <p className="field-error">{show('firstName')}</p>}
              </div>
              <div>
                <label className="field-label" htmlFor="bf-last">
                  Nachname *
                </label>
                <input
                  id="bf-last"
                  className={`field-input ${show('lastName') ? 'invalid' : ''}`}
                  value={values.lastName}
                  autoComplete="off"
                  onChange={(e) => set('lastName', e.target.value)}
                  onBlur={() => {
                    setTouched((t) => ({ ...t, lastName: true }));
                    set('lastName', normalizeName(values.lastName));
                  }}
                  placeholder="z.B. Mustermann"
                  aria-invalid={Boolean(show('lastName'))}
                />
                {show('lastName') && <p className="field-error">{show('lastName')}</p>}
              </div>
            </div>
            {(touched.firstName || touched.lastName || errors.general) && !nameCheck.ok && nameCheck.errors.general && (
              <p className="field-error font-medium">{nameCheck.errors.general}</p>
            )}
          </fieldset>

          {/* Zeitraum */}
          <fieldset>
            <legend className="mb-2 flex items-center gap-2 text-sm font-semibold text-night-900">
              <CalendarRange className="h-4 w-4 text-night-600" /> Zeitraum
            </legend>
            <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
              <div>
                <label className="field-label" htmlFor="bf-arr">
                  Anreise *
                </label>
                <input id="bf-arr" type="date" className="field-input" value={values.arrival} onChange={(e) => set('arrival', e.target.value)} />
              </div>
              <div>
                <label className="field-label" htmlFor="bf-dep">
                  Abreise *
                </label>
                <input
                  id="bf-dep"
                  type="date"
                  className={`field-input ${liveErrors.departure ? 'invalid' : ''}`}
                  value={values.departure}
                  min={values.arrival ? addDays(values.arrival, 1) : undefined}
                  onChange={(e) => set('departure', e.target.value)}
                />
              </div>
              <div className="flex items-end">
                <div className="flex h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-ice-100 px-4 text-sm font-semibold text-night-800 sm:w-auto">
                  <Moon className="h-4 w-4" /> {nights > 0 ? nightsLabel(nights) : '–'}
                </div>
              </div>
            </div>
            {liveErrors.departure && <p className="field-error">{liveErrors.departure}</p>}

            {localOverlaps.length > 0 && (
              <div className="mt-3 rounded-2xl border-2 border-amber-300 bg-amber-50 p-4 text-sm text-amber-900" role="alert">
                <p className="flex items-center gap-2 font-semibold">
                  <AlertTriangle className="h-5 w-5" /> Achtung: Überschneidung mit {localOverlaps.length === 1 ? 'einem bestehenden Aufenthalt' : `${localOverlaps.length} Aufenthalten`}
                </p>
                <ul className="mt-2 space-y-1 pl-7">
                  {localOverlaps.map((o) => (
                    <li key={o.id}>
                      <strong>{o.guest_full_name}</strong> · {formatDateCH(o.arrival)} – {formatDateCH(o.departure)}
                    </li>
                  ))}
                </ul>
                <label className="mt-3 flex cursor-pointer items-start gap-2 pl-7">
                  <input type="checkbox" className="mt-0.5 h-4 w-4 accent-amber-600" checked={overlapConfirmed} onChange={(e) => setOverlapConfirmed(e.target.checked)} />
                  <span>Ich habe die Überschneidung gesehen und möchte den Zeitraum trotzdem doppelt belegen.</span>
                </label>
              </div>
            )}
            {errors.general === 'overlap' && localOverlaps.length === 0 && (
              <div className="mt-3">
                <Alert kind="warning" title="Zeitraum inzwischen belegt">
                  Ein anderer Benutzer hat diesen Zeitraum gerade belegt. Der Kalender wird aktualisiert – bitte prüfe die Überschneidung.
                </Alert>
              </div>
            )}
          </fieldset>

          {/* Details */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="field-label" htmlFor="bf-title">
                Titel des Aufenthalts
              </label>
              <input
                id="bf-title"
                className={`field-input ${show('title') ? 'invalid' : ''}`}
                value={values.title}
                maxLength={120}
                onChange={(e) => set('title', e.target.value)}
                placeholder={autoTitle}
              />
              <p className="field-hint">Leer lassen für „{autoTitle}“.</p>
            </div>
            <div>
              <label className="field-label" htmlFor="bf-status">
                Status (optional)
              </label>
              <select id="bf-status" className="field-input" value={values.status} onChange={(e) => set('status', e.target.value as BookingStatus | '')}>
                {STATUS_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <span className="field-label">Farbe</span>
              <div className="flex flex-wrap gap-2 pt-1">
                {COLOR_OPTIONS.map((c) => (
                  <button
                    key={c.value}
                    type="button"
                    title={c.label}
                    aria-label={`Farbe ${c.label}`}
                    aria-pressed={values.color === c.value}
                    onClick={() => set('color', c.value)}
                    className={`h-8 w-8 rounded-full transition hover:scale-110 ${values.color === c.value ? 'ring-4 ring-ice-300 ring-offset-2' : ''}`}
                    style={{ background: c.value }}
                  />
                ))}
              </div>
            </div>
            <div className="sm:col-span-2">
              <label className="field-label" htmlFor="bf-notes">
                Notizen (optional)
              </label>
              <textarea
                id="bf-notes"
                rows={3}
                className={`field-input resize-y ${show('notes') ? 'invalid' : ''}`}
                value={values.notes}
                maxLength={2000}
                onChange={(e) => set('notes', e.target.value)}
                placeholder="z. B. Ankunft am späten Abend, Bettwäsche für 4 Personen"
              />
            </div>
          </div>

          {notify.allowed && (
            <RecipientPicker recipients={notify.recipients} value={notify.selection} onChange={notify.setSelection} loading={notify.loading} lockedIds={notify.lockedIds} />
          )}
          <button type="submit" className="hidden" aria-hidden tabIndex={-1} />
        </form>
      </Modal>

      <ConfirmDialog
        open={confirmDiscard}
        title="Änderungen verwerfen?"
        message="Du hast Eingaben gemacht, die noch nicht gespeichert sind. Möchtest du sie wirklich verwerfen?"
        confirmLabel="Verwerfen"
        danger
        onCancel={() => setConfirmDiscard(false)}
        onConfirm={() => {
          discardDraft();
          setConfirmDiscard(false);
          onClose();
        }}
      />
    </>
  );
}
