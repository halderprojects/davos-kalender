import { buildIcs, icsFileName } from './shared';
import type { Booking } from './types';

/** Erzeugt die .ics-Datei im Browser und startet den Download ("In Outlook übernehmen"). */
export function downloadIcs(b: Booking, apartmentName?: string) {
  const content = buildIcs(b, { apartmentName });
  const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = icsFileName(b);
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}
