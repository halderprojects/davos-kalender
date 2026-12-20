import { useState } from 'react';
import { CalendarPlus, Clock, Moon, NotebookPen, Pencil, Tag, Trash2, UserRound } from 'lucide-react';
import { deleteBooking, friendlyError } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useBookings } from '../lib/bookings';
import { downloadIcs } from '../lib/download';
import { formatDateCH, nightsBetween, nightsLabel, statusLabel, weekdayLong } from '../lib/shared';
import type { Booking } from '../lib/types';
import { ConfirmDialog, Modal, StatusBadge, useToast } from './ui';
import { RecipientPicker, useNotificationSetup, useSendAfterSave } from './RecipientPicker';

function InfoRow({ icon, label, children }: { icon: React.ReactNode; label: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-3 py-3">
      <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-ice-100 text-night-700">{icon}</div>
      <div className="min-w-0">
        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
        <div className="mt-0.5 text-[15px] text-night-900">{children}</div>
      </div>
    </div>
  );
}

export function BookingDetailModal({ booking, onClose }: { booking: Booking; onClose: () => void }) {
  const toast = useToast();
  const { settings } = useAuth();
  const { canEdit, openEdit, creatorName, refresh } = useBookings();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const notify = useNotificationSetup('delete');
  const sendAfterSave = useSendAfterSave();
  const editable = canEdit(booking);
  const nights = nightsBetween(booking.arrival, booking.departure);

  async function doDelete() {
    if (notify.selection.enabled && !notify.selection.recipientIds.length && !notify.selection.manualEmails.length) {
      toast.error('Keine Empfänger ausgewählt', 'Bitte Empfänger wählen oder die Benachrichtigung deaktivieren.');
      return;
    }
    setDeleting(true);
    try {
      const res = await deleteBooking(booking.id);
      toast.success('Aufenthalt gelöscht', `${booking.guest_full_name}, ${formatDateCH(booking.arrival)} – ${formatDateCH(booking.departure)}`);
      setConfirmDelete(false);
      onClose();
      void refresh();
      await sendAfterSave(res.history_id, notify.selection);
    } catch (e) {
      toast.error('Löschen fehlgeschlagen', friendlyError(e));
      setDeleting(false);
    }
  }

  return (
    <>
      <Modal
        open={!confirmDelete}
        onClose={onClose}
        title={
          <span className="flex items-center gap-3">
            <span className="h-3.5 w-3.5 shrink-0 rounded-full" style={{ background: booking.color }} />
            Aufenthalt: {booking.guest_full_name}
          </span>
        }
        subtitle={booking.title}
        footer={
          <>
            <button className="btn-outline mr-auto" onClick={() => downloadIcs(booking, settings?.apartment_name)}>
              <CalendarPlus className="h-4 w-4" /> In Outlook übernehmen
            </button>
            {editable && (
              <>
                <button className="btn-ghost text-red-600 hover:bg-red-50" onClick={() => setConfirmDelete(true)}>
                  <Trash2 className="h-4 w-4" /> Löschen
                </button>
                <button className="btn-primary" onClick={() => openEdit(booking.id)}>
                  <Pencil className="h-4 w-4" /> Bearbeiten
                </button>
              </>
            )}
          </>
        }
      >
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <StatusBadge status={booking.status} />
          {!booking.status && <span className="chip bg-slate-100 text-slate-600">{statusLabel(null)}</span>}
          {!editable && <span className="chip bg-slate-100 text-slate-500">Nur Ansicht</span>}
        </div>
        <div className="divide-y divide-slate-100">
          <InfoRow icon={<Tag className="h-4 w-4" />} label="Titel">
            <strong>{booking.title}</strong>
          </InfoRow>
          <InfoRow icon={<UserRound className="h-4 w-4" />} label="Hauptperson">
            <strong>{booking.guest_full_name}</strong>
          </InfoRow>
          <InfoRow icon={<Clock className="h-4 w-4" />} label="Zeitraum">
            <strong>
              {formatDateCH(booking.arrival)} – {formatDateCH(booking.departure)}
            </strong>
            <span className="block text-sm text-slate-500">
              Anreise {weekdayLong(booking.arrival)}, Abreise {weekdayLong(booking.departure)}
            </span>
          </InfoRow>
          <InfoRow icon={<Moon className="h-4 w-4" />} label="Aufenthaltsdauer">
            {nightsLabel(nights)}
          </InfoRow>
          {booking.notes && (
            <InfoRow icon={<NotebookPen className="h-4 w-4" />} label="Notizen">
              <p className="whitespace-pre-wrap">{booking.notes}</p>
            </InfoRow>
          )}
        </div>
        <p className="mt-4 text-xs text-slate-500">
          Erstellt von {creatorName(booking.created_by)} am {new Date(booking.created_at).toLocaleDateString('de-CH', { timeZone: 'Europe/Zurich' })}
          {booking.updated_at !== booking.created_at &&
            ` · zuletzt geändert von ${creatorName(booking.updated_by)} am ${new Date(booking.updated_at).toLocaleString('de-CH', { timeZone: 'Europe/Zurich', dateStyle: 'short', timeStyle: 'short' })}`}
        </p>
      </Modal>

      <ConfirmDialog
        open={confirmDelete}
        title="Aufenthalt endgültig löschen?"
        danger
        busy={deleting}
        confirmLabel="Endgültig löschen"
        onCancel={() => setConfirmDelete(false)}
        onConfirm={doDelete}
        message={
          <>
            Der Aufenthalt von <strong>{booking.guest_full_name}</strong> ({formatDateCH(booking.arrival)} – {formatDateCH(booking.departure)}) wird
            dauerhaft aus dem Kalender entfernt. Dies kann nicht rückgängig gemacht werden.
            <span className="mt-2 block text-sm text-slate-500">Tipp: Statt zu löschen kannst du den Status auf „Storniert“ setzen.</span>
          </>
        }
      >
        {notify.allowed && (
          <RecipientPicker
            title="Löschung per E-Mail mitteilen"
            recipients={notify.recipients}
            value={notify.selection}
            onChange={notify.setSelection}
            loading={notify.loading}
          />
        )}
      </ConfirmDialog>
    </>
  );
}
