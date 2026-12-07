import { useCallback, useEffect, useMemo, useState } from 'react';
import { History, Search } from 'lucide-react';
import { fetchHistory, friendlyError } from '../../lib/api';
import { ACTION_LABELS, describeHistory } from '../../lib/history';
import type { HistoryEntry } from '../../lib/types';
import { EmptyState, LoadingBlock } from '../../components/ui';

const ACTION_STYLE: Record<string, string> = {
  erstellt: 'bg-emerald-50 text-emerald-700',
  geaendert: 'bg-sky-50 text-sky-700',
  storniert: 'bg-amber-50 text-amber-700',
  geloescht: 'bg-red-50 text-red-700',
};

export function HistoryPage() {
  const [items, setItems] = useState<HistoryEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [action, setAction] = useState('');

  const load = useCallback(async () => {
    try {
      setItems(await fetchHistory(500));
    } catch (e) {
      setError(friendlyError(e));
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (items ?? []).filter((h) => (!action || h.action === action) && (!q || describeHistory(h).toLowerCase().includes(q)));
  }, [items, query, action]);

  const groups = useMemo(() => {
    const map = new Map<string, HistoryEntry[]>();
    for (const h of filtered) {
      const day = new Date(h.created_at).toLocaleDateString('de-CH', { timeZone: 'Europe/Zurich', weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' });
      map.set(day, [...(map.get(day) ?? []), h]);
    }
    return [...map.entries()];
  }, [filtered]);

  return (
    <section className="panel-light overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
        <div>
          <h2 className="card-title">Änderungsverlauf</h2>
          <p className="text-sm text-slate-500">Wer hat wann welchen Aufenthalt erstellt, geändert oder gelöscht.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input className="field-input w-56 pl-9" placeholder="Suchen …" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
          <select className="field-input w-40" value={action} onChange={(e) => setAction(e.target.value)}>
            <option value="">Alle Aktionen</option>
            {Object.entries(ACTION_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </div>
      </div>
      {error ? (
        <div className="p-5 text-sm text-red-600">{error}</div>
      ) : !items ? (
        <LoadingBlock />
      ) : filtered.length === 0 ? (
        <EmptyState icon={<History className="h-6 w-6" />} title="Keine Einträge" />
      ) : (
        <div className="px-5 py-4">
          {groups.map(([day, entries]) => (
            <div key={day} className="mb-6 last:mb-0">
              <p className="eyebrow mb-3 text-slate-400">{day}</p>
              <ol className="relative space-y-3 border-l-2 border-ice-200 pl-5">
                {entries.map((h) => (
                  <li key={h.id} className="relative">
                    <span className="absolute -left-[27px] top-1.5 h-3 w-3 rounded-full border-2 border-white bg-night-700" />
                    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                      <span className="text-xs tabular-nums text-slate-500">
                        {new Date(h.created_at).toLocaleTimeString('de-CH', { timeZone: 'Europe/Zurich', hour: '2-digit', minute: '2-digit' })}
                      </span>
                      <span className={`chip ${ACTION_STYLE[h.action]}`}>{ACTION_LABELS[h.action]}</span>
                    </div>
                    <p className="mt-1 text-[15px] text-night-900">{describeHistory(h)}</p>
                  </li>
                ))}
              </ol>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
