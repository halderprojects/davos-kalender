import { useCallback, useEffect, useState } from 'react';
import { Mail, Pencil, Plus, Star, Trash2 } from 'lucide-react';
import { deleteRecipient, fetchRecipients, friendlyError, saveRecipient } from '../../lib/api';
import { isValidEmail } from '../../lib/shared';
import type { EmailRecipient } from '../../lib/types';
import { ConfirmDialog, EmptyState, LoadingBlock, Modal, Spinner, Toggle, useToast } from '../../components/ui';

const EMPTY: Partial<EmailRecipient> = { label: '', email: '', description: '', active: true, is_default: false, sort_order: 100 };

export function RecipientsPage() {
  const toast = useToast();
  const [list, setList] = useState<EmailRecipient[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Partial<EmailRecipient> | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<EmailRecipient | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setList(await fetchRecipients());
      setError(null);
    } catch (e) {
      setError(friendlyError(e));
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  async function save() {
    if (!editing) return;
    const label = (editing.label ?? '').trim();
    const email = (editing.email ?? '').trim().toLowerCase();
    if (label.length < 2) return setFormError('Bitte eine Bezeichnung oder einen Namen angeben.');
    if (!isValidEmail(email)) return setFormError('Bitte eine gültige E-Mail-Adresse angeben.');
    setBusy(true);
    try {
      await saveRecipient({ ...editing, label, email });
      toast.success('Empfänger gespeichert');
      setEditing(null);
      await load();
    } catch (e) {
      setFormError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  }

  async function quickToggle(r: EmailRecipient, patch: Partial<EmailRecipient>) {
    try {
      await saveRecipient({ ...r, ...patch });
      await load();
    } catch (e) {
      toast.error('Speichern fehlgeschlagen', friendlyError(e));
    }
  }

  return (
    <section className="panel-light overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
        <div>
          <h2 className="card-title">E-Mail-Empfänger</h2>
          <p className="text-sm text-slate-500">
            Gespeicherte Kontakte erscheinen beim Erstellen eines Aufenthalts als Auswahl. <Star className="inline h-3.5 w-3.5 text-amber-500" /> = Standardempfänger: bei einem neuen Aufenthalt immer Pflicht (nicht abwählbar), bei Änderungen und Löschungen vorausgewählt.
          </p>
        </div>
        <button
          className="btn-primary"
          onClick={() => {
            setFormError(null);
            setEditing({ ...EMPTY });
          }}
        >
          <Plus className="h-4 w-4" /> Empfänger hinzufügen
        </button>
      </div>

      {error ? (
        <div className="p-5 text-sm text-red-600">{error}</div>
      ) : !list ? (
        <LoadingBlock />
      ) : list.length === 0 ? (
        <EmptyState
          icon={<Mail className="h-6 w-6" />}
          title="Noch keine Empfänger"
          text="Lege z. B. „Administrator“ und „Haushälterin“ mit ihren E-Mail-Adressen an."
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="table-clean table-stack sm:min-w-[680px]">
            <thead>
              <tr>
                <th>Bezeichnung</th>
                <th>E-Mail-Adresse</th>
                <th>Funktion</th>
                <th>Standard</th>
                <th>Aktiv</th>
                <th className="text-right">Aktionen</th>
              </tr>
            </thead>
            <tbody>
              {list.map((r) => (
                <tr key={r.id} className={r.active ? '' : 'opacity-60'}>
                  <td data-label="Bezeichnung" className="font-medium text-night-900">{r.label}</td>
                  <td data-label="E-Mail-Adresse" className="text-slate-600">{r.email}</td>
                  <td data-label="Funktion" className="text-slate-500">{r.description ?? '—'}</td>
                  <td data-label="Standard">
                    <button onClick={() => quickToggle(r, { is_default: !r.is_default })} title="Als Standardempfänger markieren" aria-pressed={r.is_default}>
                      <Star className={`h-5 w-5 transition ${r.is_default ? 'fill-amber-400 text-amber-500' : 'text-slate-300 hover:text-amber-400'}`} />
                    </button>
                  </td>
                  <td data-label="Aktiv">
                    <input type="checkbox" className="h-4 w-4 accent-night-700" checked={r.active} onChange={() => quickToggle(r, { active: !r.active })} aria-label="Aktiv" />
                  </td>
                  <td>
                    <div className="flex justify-end gap-1">
                      <button
                        className="btn-ghost btn-sm"
                        onClick={() => {
                          setFormError(null);
                          setEditing({ ...r });
                        }}
                        title="Bearbeiten"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button className="btn-ghost btn-sm text-red-600 hover:bg-red-50" onClick={() => setToDelete(r)} title="Löschen">
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        open={Boolean(editing)}
        onClose={() => !busy && setEditing(null)}
        title={editing?.id ? 'Empfänger bearbeiten' : 'Empfänger hinzufügen'}
        size="md"
        footer={
          <>
            <button className="btn-ghost" onClick={() => setEditing(null)} disabled={busy}>
              Abbrechen
            </button>
            <button className="btn-primary" onClick={save} disabled={busy}>
              {busy && <Spinner className="h-4 w-4" />} Speichern
            </button>
          </>
        }
      >
        {editing && (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              void save();
            }}
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="field-label">Bezeichnung / Name *</label>
                <input className="field-input" value={editing.label ?? ''} onChange={(e) => setEditing({ ...editing, label: e.target.value })} placeholder="z. B. Haushälterin" />
              </div>
              <div>
                <label className="field-label">E-Mail-Adresse *</label>
                <input type="email" className="field-input" value={editing.email ?? ''} onChange={(e) => setEditing({ ...editing, email: e.target.value })} placeholder="name@beispiel.ch" />
              </div>
            </div>
            <div>
              <label className="field-label">Funktion / Beschreibung</label>
              <input className="field-input" value={editing.description ?? ''} onChange={(e) => setEditing({ ...editing, description: e.target.value })} placeholder="z. B. Reinigung & Schlüsselübergabe" maxLength={160} />
            </div>
            <div>
              <label className="field-label">Reihenfolge</label>
              <input type="number" className="field-input w-32" value={editing.sort_order ?? 100} onChange={(e) => setEditing({ ...editing, sort_order: Number(e.target.value) || 100 })} />
              <p className="field-hint">Kleinere Zahlen erscheinen weiter oben.</p>
            </div>
            <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 px-4">
              <Toggle checked={editing.active ?? true} onChange={(v) => setEditing({ ...editing, active: v })} label="Aktiv" description="Nur aktive Empfänger stehen zur Auswahl." />
              <Toggle
                checked={editing.is_default ?? false}
                onChange={(v) => setEditing({ ...editing, is_default: v })}
                label="Standardempfänger"
                description="Wird bei jeder neuen Buchung automatisch vorausgewählt."
              />
            </div>
            {formError && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{formError}</p>}
            <button type="submit" className="hidden" />
          </form>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(toDelete)}
        danger
        busy={busy}
        title="Empfänger löschen?"
        confirmLabel="Löschen"
        message={<>„{toDelete?.label}“ wird aus der Empfängerliste entfernt. Das Versandprotokoll bleibt erhalten.</>}
        onCancel={() => setToDelete(null)}
        onConfirm={async () => {
          if (!toDelete) return;
          setBusy(true);
          try {
            await deleteRecipient(toDelete.id);
            toast.success('Empfänger gelöscht');
            setToDelete(null);
            await load();
          } catch (e) {
            toast.error('Löschen fehlgeschlagen', friendlyError(e));
          } finally {
            setBusy(false);
          }
        }}
      />
    </section>
  );
}
