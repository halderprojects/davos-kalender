import { useCallback, useEffect, useRef, useState } from 'react';
import { Download, FileText, RefreshCw, Trash2, Upload } from 'lucide-react';
import { friendlyError } from '../../lib/api';
import {
  deleteDocument,
  downloadDocument,
  formatFileSize,
  listDocuments,
  MAX_DOCUMENT_MB,
  safeFileName,
  uploadDocument,
  type AppDocument,
} from '../../lib/documents';
import { Alert, ConfirmDialog, EmptyState, LoadingBlock, Spinner, useToast } from '../../components/ui';

export function DocumentsPage() {
  const toast = useToast();
  const [list, setList] = useState<AppDocument[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [toDelete, setToDelete] = useState<AppDocument | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const replaceTarget = useRef<string | null>(null);

  const load = useCallback(async () => {
    try {
      setList(await listDocuments());
      setError(null);
    } catch (e) {
      setError(friendlyError(e));
      setList([]);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  function pick(replaceName: string | null) {
    replaceTarget.current = replaceName;
    fileInput.current?.click();
  }

  async function onFile(file: File | undefined) {
    if (!file) return;
    const target = replaceTarget.current;
    setBusy(true);
    try {
      if (target && safeFileName(file.name) !== target) {
        // Ersetzen unter neuem Namen: neue Datei hochladen, dann alte entfernen.
        await uploadDocument(file, false);
        await deleteDocument(target);
      } else {
        await uploadDocument(file, Boolean(target));
      }
      toast.success(target ? 'Dokument ersetzt' : 'Dokument hochgeladen', 'Die Benutzer sehen es auf der Übersicht.');
      await load();
    } catch (e) {
      toast.error('Hochladen fehlgeschlagen', friendlyError(e));
    } finally {
      setBusy(false);
      replaceTarget.current = null;
      if (fileInput.current) fileInput.current.value = '';
    }
  }

  async function confirmDelete() {
    if (!toDelete) return;
    setBusy(true);
    try {
      await deleteDocument(toDelete.name);
      toast.success('Dokument gelöscht');
      setToDelete(null);
      await load();
    } catch (e) {
      toast.error('Löschen fehlgeschlagen', friendlyError(e));
    } finally {
      setBusy(false);
    }
  }

  async function download(name: string) {
    try {
      await downloadDocument(name);
    } catch (e) {
      toast.error('Download fehlgeschlagen', friendlyError(e));
    }
  }

  return (
    <section className="panel-light overflow-hidden">
      <input ref={fileInput} type="file" accept="application/pdf,.pdf" className="hidden" onChange={(e) => void onFile(e.target.files?.[0])} />
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
        <div>
          <h2 className="card-title">Dokumente</h2>
          <p className="text-sm text-slate-500">
            PDFs für alle Benutzer, z. B. das „Halder Huus“-PDF mit Infos zur Wohnung, Gästekarten und Checkout-Checkliste. Sie erscheinen auf der Übersicht
            zum Herunterladen. Nur angemeldete Benutzer haben Zugriff. Höchstens {MAX_DOCUMENT_MB} MB pro Datei.
          </p>
        </div>
        <button className="btn-primary" onClick={() => pick(null)} disabled={busy}>
          {busy ? <Spinner className="h-4 w-4" /> : <Upload className="h-4 w-4" />} PDF hochladen
        </button>
      </div>

      {error ? (
        <div className="p-5">
          <Alert kind="error" title="Dokumente konnten nicht geladen werden">
            {error} Falls der Speicher noch nicht eingerichtet ist: in GitHub unter „Actions“ den Workflow „Supabase einrichten“ ausführen.
          </Alert>
        </div>
      ) : !list ? (
        <LoadingBlock />
      ) : list.length === 0 ? (
        <EmptyState icon={<FileText className="h-6 w-6" />} title="Noch keine Dokumente" text="Lade z. B. das „Halder Huus“-PDF hoch. Der Dateiname wird als Titel angezeigt." />
      ) : (
        <ul className="divide-y divide-slate-100">
          {list.map((d) => (
            <li key={d.name} className="flex flex-wrap items-center gap-3 px-5 py-4">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-ice-100 text-night-700">
                <FileText className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="break-words font-semibold text-night-900">{d.title}</p>
                <p className="break-words text-xs text-slate-500">
                  {d.name}
                  {d.size != null && ` · ${formatFileSize(d.size)}`}
                  {d.updatedAt && ` · aktualisiert ${new Date(d.updatedAt).toLocaleString('de-CH', { timeZone: 'Europe/Zurich', dateStyle: 'short', timeStyle: 'short' })}`}
                </p>
              </div>
              <div className="ml-auto flex items-center gap-1">
                <button className="rounded-full p-2 text-slate-500 hover:bg-ice-50 hover:text-night-800" title="Herunterladen" aria-label={`${d.title} herunterladen`} onClick={() => void download(d.name)}>
                  <Download className="h-4.5 w-4.5" />
                </button>
                <button className="rounded-full p-2 text-slate-500 hover:bg-ice-50 hover:text-night-800" title="Durch neue Version ersetzen" aria-label={`${d.title} ersetzen`} onClick={() => pick(d.name)} disabled={busy}>
                  <RefreshCw className="h-4.5 w-4.5" />
                </button>
                <button className="rounded-full p-2 text-slate-500 hover:bg-red-50 hover:text-red-600" title="Löschen" aria-label={`${d.title} löschen`} onClick={() => setToDelete(d)} disabled={busy}>
                  <Trash2 className="h-4.5 w-4.5" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <ConfirmDialog
        open={Boolean(toDelete)}
        title="Dokument löschen?"
        message={`„${toDelete?.title}“ wird gelöscht und steht den Benutzern nicht mehr zum Download zur Verfügung.`}
        confirmLabel="Löschen"
        danger
        busy={busy}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setToDelete(null)}
      />
    </section>
  );
}
