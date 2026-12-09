/** El trabajo de lectura en curso: sigue aunque se salga de «Mis documentos». */
import { create } from 'zustand';
import type { Progress, Report } from '@/lib/doc-index';

interface Store {
  /** null si no se está leyendo nada. */
  progress: { done: number; total: number; name: string } | null;
  stopping: boolean;
  last: string[];
  run: (work: (progress: Progress, stopped: () => boolean) => Promise<Report | null>) => Promise<Report | null>;
  stop: () => void;
}

export const useLibrary = create<Store>()((set, get) => ({
  progress: null,
  stopping: false,
  last: [],
  run: async (work) => {
    if (get().progress) return null;
    set({ progress: { done: 0, total: 0, name: '' }, stopping: false, last: [] });
    try {
      const report = await work(
        (done, total, name) => set({ progress: { done, total, name } }),
        () => get().stopping,
      );
      if (report) {
        const lines = [`${report.stopped ? 'Detenido' : 'Listo'}: ${report.added} leídos.`];
        if (report.same) lines.push(`${report.same} ya estaban.`);
        if (report.unsupported) lines.push(`${report.unsupported} con formato no admitido.`);
        if (report.notes.length) lines.push('Avisos:', ...report.notes.slice(0, 10));
        if (report.failed.length) lines.push(`No se pudieron leer ${report.failed.length}:`, ...report.failed.slice(0, 15));
        set({ last: lines });
      }
      return report;
    } finally {
      set({ progress: null, stopping: false });
    }
  },
  stop: () => set({ stopping: true }),
}));
