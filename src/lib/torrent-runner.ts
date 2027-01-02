/**
 * P130: quien baja los torrents de la lista, uno a la vez. Antes vivía dentro de la pantalla «Torrents» y solo corría con ella abierta;
 * ahora lo usan también Transmitir y el mando de TV. El estado va fuera de los componentes: montar varios no baja dos a la vez, y salir
 * de una pantalla no corta la descarga.
 */
import { useEffect } from 'react';
import { useCast } from '@/store/cast';
import { useTorrents } from '@/store/torrents';
import { runJob } from './linux-job';
import { mimeOfUrl } from './stream';
import { downloadCommand, downloadedFiles, failureReason, nextToDownload, parseProgress, phoneUri } from './torrents';

let corriendo = false;
let cortar: (() => void) | null = null;

/** Detiene lo que se está bajando (la lista lo deja como «Detenido»). */
export const detenerTorrent = (): void => cortar?.();

/** Pasa videos bajados (rutas del Linux) a la cola de Transmitir. */
export function aLaCola(files: string[]): void {
  useCast.getState().add(files.map((f, n) => ({ id: `torrent-${Date.now()}-${n}`, name: f.split('/').pop()!.replace(/\.[^.]+$/, ''), uri: phoneUri(f), mime: mimeOfUrl(f) ?? 'video/*' })));
}

/** Empieza el siguiente de la lista si no hay nada bajando. Se llama al cambiar la lista y al terminar cada uno. */
export function arrancar(): void {
  if (corriendo) return;
  const next = nextToDownload(useTorrents.getState().items);
  if (!next) return;
  corriendo = true;
  const patch = useTorrents.getState().patch;
  patch(next.id, { state: 'bajando', info: 'Preparando (la primera vez instala aria2)…' });
  void runJob(
    downloadCommand(next),
    true,
    'Descargando torrent…',
    (line) => {
      const p = parseProgress(line);
      if (p) patch(next.id, { percent: p.percent, info: `${p.done} de ${p.total} · ${p.speed}/s · ${p.eta}` });
    },
    (c) => {
      cortar = c;
    },
  )
    .then((r) => {
      if (r.code === 0) {
        const files = downloadedFiles(r.output.split('\n'));
        patch(next.id, { state: 'listo', percent: 100, info: 'En la carpeta Descargas del teléfono', files });
        if (next.transmitir && files.length) aLaCola(files);
      } else patch(next.id, r.code === 130 ? { state: 'error', error: 'Detenido.' } : { state: 'error', error: failureReason(r.output) });
    })
    .catch((e: unknown) => patch(next.id, { state: 'error', error: String(e) }))
    .finally(() => {
      corriendo = false;
      cortar = null;
      arrancar();
    });
}

/** Monta esto en cualquier pantalla que agregue torrents: mientras esté montada, la lista se va bajando. */
export function useTorrentRunner(): void {
  const items = useTorrents((s) => s.items);
  useEffect(() => {
    arrancar();
  }, [items]);
}
