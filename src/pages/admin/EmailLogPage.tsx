import { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Inbox, RotateCw, XCircle } from 'lucide-react';
import { fetchDeliveries, fetchEmailLog, fetchHistory, friendlyError, retryDelivery } from '../../lib/api';
import { ACTION_LABELS } from '../../lib/history';
import { formatDateCH } from '../../lib/shared';
import type { EmailLogEntry, HistoryEntry } from '../../lib/types';
import { EmptyState, LoadingBlock, Spinner, useToast } from '../../components/ui';

export function EmailLogPage() {
  const toast = useToast();
  const [log, setLog] = useState<EmailLogEntry[] | null>(null);
  const [history, setHistory] = useState<Record<string, HistoryEntry>>({});
  const [deliveryStatus, setDeliveryStatus] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<'' | 'gesendet' | 'fehlgeschlagen'>('');
  const [retrying, setRetrying] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [l, h] = await Promise.all([fetchEmailLog(500), fetchHistory(1000)]);
      setLog(l);
      setHistory(Object.fromEntries(h.map((x) => [x.id, x])));
      const ids = [...new Set(l.filter((x) => x.status === 'fehlgeschlagen' && x.delivery_id).map((x) => x.delivery_id!))];
      const d = await fetchDeliveries(ids);
      setDeliveryStatus(Object.fromEntries(d.map((x) => [x.id, x.status])));
      setError(null);
    } catch (e) {
      setError(friendlyError(e));
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => (log ?? []).filter((x) => !filter || x.status === filter), [log, filter]);
  const failedOpen = (log ?? []).filter((x) => x.status === 'fehlgeschlagen' && x.delivery_id && deliveryStatus[x.delivery_id] === 'fehlgeschlagen').length;

  async function retry(entry: EmailLogEntry) {
    if (!entry.delivery_id) return;
    setRetrying(entry.id);
    try {
      const res = await retryDelivery(entry.delivery_id);
      if (res.results?.[0]?.status === 'gesendet') toast.success('Erneut versendet', entry.recipient_email);
      else toast.error('Erneuter Versand fehlgeschlagen', res.results?.[0]?.error ?? 'Unbekannter Fehler');
      await load();
    } catch (e) {
      toast.error('Erneuter Versand fehlgeschlagen', friendlyError(e));
    } finally {
      setRetrying(null);
    }
  }

  function bookingRef(e: EmailLogEntry): string {
    const h = e.history_id ? history[e.history_id] : undefined;
    const d = h?.new_data ?? h?.old_data;
    if (!d) return '—';
    return `${d.guest_first_name} ${d.guest_last_name} · ${formatDateCH(String(d.arrival))}`;
  }

  return (
    <section className="panel-light overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
        <div>
          <h2 className="card-title">Versandprotokoll</h2>
          <p className="text-sm text-slate-500">
            Alle versendeten Benachrichtigungen. {failedOpen > 0 && <strong className="text-red-600">{failedOpen} fehlgeschlagen und noch offen.</strong>}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <select className="field-input w-44" value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)}>
            <option value="">Alle</option>
            <option value="gesendet">Erfolgreich</option>
            <option value="fehlgeschlagen">Fehlgeschlagen</option>
          </select>
          <button className="btn-outline" onClick={() => void load()}>
            <RotateCw className="h-4 w-4" /> Aktualisieren
          </button>
        </div>
      </div>
      {error ? (
        <div className="p-5 text-sm text-red-600">{error}</div>
      ) : !log ? (
        <LoadingBlock />
      ) : filtered.length === 0 ? (
        <EmptyState icon={<Inbox className="h-6 w-6" />} title="Noch keine E-Mails versendet" />
      ) : (
        <div className="overflow-x-auto">
          <table className="table-clean table-stack sm:min-w-[860px]">
            <thead>
              <tr>
                <th>Zeitpunkt</th>
                <th>Empfänger</th>
                <th>Aufenthalt</th>
                <th>Anlass</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {filtered.map((e) => {
                const open = e.status === 'fehlgeschlagen' && e.delivery_id && deliveryStatus[e.delivery_id] === 'fehlgeschlagen';
                return (
                  <tr key={e.id}>
                    <td data-label="Zeitpunkt" className="whitespace-nowrap text-xs text-slate-600">
                      {new Date(e.sent_at).toLocaleString('de-CH', { timeZone: 'Europe/Zurich', dateStyle: 'short', timeStyle: 'short' })}
                    </td>
                    <td data-label="Empfänger" className="text-slate-700">{e.recipient_email}</td>
                    <td data-label="Aufenthalt">
                      <div className="min-w-0">
                        <span className="block text-night-900">{bookingRef(e)}</span>
                        <span className="block max-w-xs text-xs text-slate-400 sm:truncate" title={e.subject}>
                          {e.subject}
                        </span>
                      </div>
                    </td>
                    <td data-label="Anlass">{ACTION_LABELS[e.event]}</td>
                    <td data-label="Status">
                      {e.status === 'gesendet' ? (
                        <span className="chip bg-emerald-50 text-emerald-700">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Gesendet
                        </span>
                      ) : (
                        <div>
                          <span className="chip bg-red-50 text-red-700">
                            <XCircle className="h-3.5 w-3.5" /> Fehlgeschlagen
                          </span>
                          {e.error_message && <p className="mt-1 max-w-xs text-xs text-red-600">{e.error_message}</p>}
                          {!open && e.delivery_id && <p className="mt-1 text-xs text-slate-400">später erfolgreich wiederholt</p>}
                        </div>
                      )}
                    </td>
                    <td className="text-right">
                      {open && (
                        <button className="btn-outline btn-sm" onClick={() => retry(e)} disabled={retrying !== null}>
                          {retrying === e.id ? <Spinner className="h-3.5 w-3.5" /> : <RotateCw className="h-3.5 w-3.5" />} Erneut senden
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
