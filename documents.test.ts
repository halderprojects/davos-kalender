import { describe, expect, it } from 'vitest';
import { documentTitle, formatFileSize, safeFileName } from '../src/lib/documents';

describe('Dokumente', () => {
  it('erzeugt sichere Dateinamen', () => {
    expect(safeFileName('Halder Huus – Infos & Gästekarten.pdf')).toBe('Halder-Huus-Infos-Gaestekarten.pdf');
    expect(safeFileName('???.PDF')).toBe('Dokument.pdf');
  });
  it('zeigt lesbare Titel', () => {
    expect(documentTitle('Halder-Huus_Infos.pdf')).toBe('Halder Huus Infos');
  });
  it('formatiert Dateigrößen', () => {
    expect(formatFileSize(2_500_000)).toBe('2,4 MB');
    expect(formatFileSize(300)).toBe('1 KB');
  });
});
