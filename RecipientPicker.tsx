import { useEffect, useState } from 'react';
import { Mail, Paperclip, Plus, X } from 'lucide-react';
import { fetchPrefs, fetchSelectableRecipients, friendlyError, sendNotification } from '../lib/api';
import { useAuth } from '../lib/auth';
import { isValidEmail } from '../lib/shared';
import type { NotificationRequest, SelectableRecipient } from '../lib/types';
import { Spinner, useToast } from './ui';

export type NotifyEvent = 'create' | 'update' | 'delete';

export interface NotificationSelection extends NotificationRequest {
  enabled: boolean;
}

/** Lädt Empfängerliste und Voreinstellungen (Admin-Standardempfänger + persönliche Auswahl). */
export function useNotificationSetup(event: NotifyEvent) {
  const { settings, profile, isAdmin } = useAuth();
  const [recipients, setRecipients] = useState<SelectableRecipient[]>([]);
  const [selection, setSelection] = useState<NotificationSelection>({ enabled: false, recipientIds: [], manualEmails: [], attachIcs: true });
  const [loading, setLoading] = useState(true);
  /** Pflichtempfänger: Bei Neuanlage sind die Standardempfänger (Stern) fest angekreuzt. */
  const [lockedIds, setLockedIds] = useState<string[]>([]);
  const allowed = Boolean(settings?.email_enabled && (isAdmin || settings?.users_can_notify));

  useEffect(() => {
    let cancelled = false;
    if (!allowed || !profile || !settings) {
      setLoading(false);
      return;
    }
    (async () => {
      try {
        const [list, prefs] = await Promise.all([fetchSelectableRecipients(), fetchPrefs(profile.id).catch(() => null)]);
        if (cancelled) return;
        setRecipients(list);
        const mandatory = event === 'create' ? list.filter((r) => r.is_default).map((r) => r.id) : [];
        setLockedIds(mandatory);
        const defaults = new Set(list.filter((r) => r.is_default).map((r) => r.id));
        prefs?.preselected_recipient_ids?.forEach((id) => list.some((r) => r.id === id) && defaults.add(id));
        const ruleDefault = event === 'create' ? settings.notify_on_create : event === 'update' ? settings.notify_on_update : settings.notify_on_delete;
        const personal = event === 'create' ? prefs?.notify_on_create : event === 'update' ? prefs?.notify_on_update : prefs?.notify_on_delete;
        setSelection({
          enabled: mandatory.length > 0 || ((personal ?? ruleDefault) && (defaults.size > 0 || list.length > 0)),
          recipientIds: [...defaults],
          manualEmails: [],
          attachIcs: prefs?.attach_ics ?? settings.attach_ics_default,
        });
      } catch {
        /* Empfänger optional – Speichern bleibt möglich */
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [allowed, profile, settings, event]);

  // Pflichtempfänger lassen sich nicht abwählen, und der Versand bleibt eingeschaltet.
  const setLockedSelection = (v: NotificationSelection) => {
    if (!lockedIds.length) return setSelection(v);
    setSelection({ ...v, enabled: true, recipientIds: [...new Set([...lockedIds, ...v.recipientIds])] });
  };

  return { allowed, recipients, selection, setSelection: setLockedSelection, loading, lockedIds };
}

/** Versendet nach dem Speichern und meldet das Ergebnis deutlich. */
export function useSendAfterSave() {
  const toast = useToast();
  return async (historyId: string | null, sel: NotificationSelection) => {
    if (!sel.enabled || (!sel.recipientIds.length && !sel.manualEmails.length)) return;
    if (!historyId) {
      toast.info('Keine E-Mail versendet', 'Es wurden keine inhaltlichen Änderungen gespeichert.');
      return;
    }
    try {
      const res = await sendNotification(historyId, sel);
      if (res.failed === 0) {
        toast.success('E-Mail versendet', `Benachrichtigung an ${res.sent} Empfänger gesendet.`);
      } else {
        const failedNames = res.results.filter((r) => r.status === 'fehlgeschlagen').map((r) => r.label).join(', ');
        toast.warning(
          'Aufenthalt gespeichert – E-Mail teilweise fehlgeschlagen',
          `Nicht zugestellt an: ${failedNames}. Der Administrator kann den Versand im Versandprotokoll erneut anstoßen.`,
          true,
        );
      }
    } catch (e) {
      toast.warning('Aufenthalt gespeichert – E-Mail NICHT versendet', `${friendlyError(e)} Der Kalendereintrag bleibt gespeichert.`, true);
    }
  };
}

export function RecipientPicker({
  recipients,
  value,
  onChange,
  loading,
  title = 'E-Mail-Benachrichtigung',
  lockedIds = [],
}: {
  recipients: SelectableRecipient[];
  value: NotificationSelection;
  onChange: (v: NotificationSelection) => void;
  loading?: boolean;
  title?: string;
  lockedIds?: string[];
}) {
  const { settings, isAdmin } = useAuth();
  const [draft, setDraft] = useState('');
  const [draftError, setDraftError] = useState<string | null>(null);
  const manualAllowed = isAdmin || Boolean(settings?.users_can_add_manual_emails);
  const maxManual = isAdmin ? 20 : settings?.max_manual_emails ?? 0;

  const mailLocked = lockedIds.length > 0;

  const toggle = (id: string) => {
    if (lockedIds.includes(id)) return;
    const ids = value.recipientIds.includes(id) ? value.recipientIds.filter((x) => x !== id) : [...value.recipientIds, id];
    onChange({ ...value, recipientIds: ids });
  };

  const addManual = () => {
    const email = draft.trim().toLowerCase();
    if (!email) return;
    if (!isValidEmail(email)) return setDraftError('Bitte eine gültige E-Mail-Adresse eingeben.');
    if (value.manualEmails.includes(email)) return setDraftError('Diese Adresse ist bereits hinzugefügt.');
    if (value.manualEmails.length >= maxManual) return setDraftError(`Höchstens ${maxManual} zusätzliche Adressen.`);
    onChange({ ...value, manualEmails: [...value.manualEmails, email] });
    setDraft('');
    setDraftError(null);
  };

  const total = value.recipientIds.length + value.manualEmails.length;

  return (
    <div className="rounded-2xl border border-slate-200 bg-ice-50/60 p-4">
      <label className="flex cursor-pointer items-center justify-between gap-3">
        <span className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-night-700 shadow-sm">
            <Mail className="h-4.5 w-4.5" />
          </span>
          <span>
            <span className="block text-sm font-semibold text-night-900">{title}</span>
            <span className="block text-xs text-slate-500">
              {value.enabled ? (total ? `${total} Empfänger ausgewählt` : 'Bitte Empfänger auswählen') : 'Keine E-Mail senden'}
              {mailLocked && ' · Pflicht bei Neuanlage'}
            </span>
          </span>
        </span>
        <input
          type="checkbox"
          className="h-5 w-5 rounded accent-night-700"
          checked={value.enabled}
          disabled={mailLocked}
          title={mailLocked ? 'Bei einem neuen Aufenthalt wird immer eine E-Mail versendet.' : undefined}
          onChange={(e) => onChange({ ...value, enabled: e.target.checked })}
        />
      </label>

      {value.enabled && (
        <div className="mt-4 space-y-4 animate-fade-in">
          {loading ? (
            <Spinner label="Empfänger werden geladen …" />
          ) : recipients.length === 0 ? (
            <p className="text-sm text-slate-500">Es sind noch keine gespeicherten Empfänger hinterlegt.</p>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2">
              {recipients.map((r) => {
                const locked = lockedIds.includes(r.id);
                return (
                <label
                  key={r.id}
                  title={locked ? 'Pflichtempfänger – kann bei Neuanlage nicht abgewählt werden.' : undefined}
                  className={`flex items-start gap-3 rounded-xl border bg-white px-3 py-2.5 transition ${locked ? 'cursor-not-allowed' : 'cursor-pointer hover:border-night-600'} ${
                    value.recipientIds.includes(r.id) ? 'border-night-600 ring-2 ring-ice-200' : 'border-slate-200'
                  }`}
                >
                  <input
                    type="checkbox"
                    className="mt-0.5 h-4 w-4 accent-night-700"
                    checked={locked || value.recipientIds.includes(r.id)}
                    disabled={locked}
                    onChange={() => toggle(r.id)}
                  />
                  <span className="min-w-0">
                    <span className="block text-sm font-medium text-night-900">
                      {r.label}
                      {locked && <span className="ml-1.5 text-xs font-normal text-slate-500">(Pflicht)</span>}
                    </span>
                    {r.description && <span className="block truncate text-xs text-slate-500">{r.description}</span>}
                  </span>
                </label>
                );
              })}
            </div>
          )}

          {manualAllowed && maxManual > 0 && (
            <div>
              <div className="flex gap-2">
                <input
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  className={`field-input ${draftError ? 'invalid' : ''}`}
                  placeholder="Weitere E-Mail-Adresse hinzufügen"
                  value={draft}
                  onChange={(e) => {
                    setDraft(e.target.value);
                    setDraftError(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addManual();
                    }
                  }}
                />
                <button type="button" className="btn-outline shrink-0" onClick={addManual}>
                  <Plus className="h-4 w-4" /> Hinzufügen
                </button>
              </div>
              {draftError && <p className="field-error">{draftError}</p>}
              {value.manualEmails.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {value.manualEmails.map((m) => (
                    <span key={m} className="chip bg-white text-night-800 ring-1 ring-slate-200">
                      {m}
                      <button
                        type="button"
                        className="rounded-full p-0.5 text-slate-400 hover:text-red-600"
                        onClick={() => onChange({ ...value, manualEmails: value.manualEmails.filter((x) => x !== m) })}
                        aria-label={`${m} entfernen`}
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          <label className="flex cursor-pointer items-center gap-2 text-sm text-night-800">
            <input type="checkbox" className="h-4 w-4 accent-night-700" checked={value.attachIcs} onChange={(e) => onChange({ ...value, attachIcs: e.target.checked })} />
            <Paperclip className="h-4 w-4 text-slate-400" /> Kalenderdatei (.ics) für Outlook anhängen
          </label>
        </div>
      )}
    </div>
  );
}
