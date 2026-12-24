import { useEffect, useState } from 'react';
import { Download, FileText } from 'lucide-react';
import { downloadDocument, formatFileSize, listDocuments, type AppDocument } from '../lib/documents';
import { friendlyError } from '../lib/api';
import { Spinner, useToast } from './ui';

/** Download-Bereich für Benutzer, z. B. das „Halder Huus“-PDF. Erscheint nur, wenn Dokumente hinterlegt sind. */
export function DocumentsCard() {
  const toast = useToast();
  const [docs, setDocs] = useState<AppDocument[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    listDocuments()
      .then((d) => !cancelled && setDocs(d))
      .catch(() => !cancelled && setDocs([]));
    return () => {
      cancelled = true;
    };
  }, []);

  if (!docs || docs.length === 0) return null;

  async function download(name: string) {
    setBusy(name);
    try {
      await downloadDocument(name);
    } catch (e) {
      toast.error('Download fehlgeschlagen', friendlyError(e));
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="glass animate-rise mb-8 rounded-[28px] p-5 text-white" aria-label="Infos zur Wohnung">
      <div className="mb-3 flex items-center gap-2 text-ice-200">
        <FileText className="h-4 w-4" />
        <span className="eyebrow text-[11px]">Infos zur Wohnung</span>
      </div>
      <p className="mb-4 text-sm text-ice-100/85">Wohnungsinfos, Gästekarten, Checkout-Checkliste und mehr zum Herunterladen.</p>
      <div className="flex flex-wrap gap-2">
        {docs.map((d) => (
          <button key={d.name} className="btn-ice max-w-full whitespace-normal rounded-3xl text-left" onClick={() => void download(d.name)} disabled={busy === d.name}>
            {busy === d.name ? <Spinner className="h-4 w-4 shrink-0" /> : <Download className="h-4 w-4 shrink-0" />}
            <span className="min-w-0 break-words">
              {d.title}
              {d.size != null && <span className="ml-2 whitespace-nowrap text-xs font-normal opacity-70">PDF · {formatFileSize(d.size)}</span>}
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}
