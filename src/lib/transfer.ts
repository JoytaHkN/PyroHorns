/** Descarga con avance: el aviso global la muestra mientras dura. */
import { addDownloadListener, downloadFile } from '@pyrohorns/llama';
import { useTransfers } from '@/store/transfers';

/** Baja `url` a `dest` (ruta normal). `bytes` es el tamaño esperado, para calcular el porcentaje. false si se canceló. */
export async function downloadWithProgress(url: string, dest: string, label: string, bytes: number): Promise<boolean> {
  const { start, progress, end } = useTransfers.getState();
  const id = `${label}|${dest}`;
  start(id, label, bytes);
  const off = addDownloadListener((e) => {
    if (e.path === dest) progress(id, e.done, e.total || bytes);
  });
  try {
    return await downloadFile(url, dest);
  } finally {
    off();
    end(id);
  }
}
